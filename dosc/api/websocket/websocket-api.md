# LawIM WebSocket 接口文档（im-server）

> 本文依据当前源码整理，对应模块：`im-server`（Netty 实现，非 Spring WebSocket）。
> 主要源码：`im-server/src/main/java/law/imserver/netty/`、协议模型在 `im-common/src/main/java/law/imcommon/model/`。
> 最近核对：2026-11-26（登录封禁校验、系统消息链路、群消息处理器与结果回执消费、好友在线状态推送、异常时关闭连接已按最新代码更新）。

---

## 1. 服务与连接

| 项 | 值 | 来源 |
|---|---|---|
| WebSocket 地址 | `ws://localhost:19091/im` | `im-server/application.yml`：`websocket.port=19091` |
| 路径 | 固定 `/im`，其他路径握手失败 | `WebSocketServerProtocolHandler("/im")` |
| 开关 | `websocket.enable=true` 时才启动（`matchIfMissing=false`） | `WebSocketServer` 上的 `@ConditionalOnProperty` |
| HTTP 端口 | `server.port=19091` | 该模块不依赖 web starter，进程实际只监听 `websocket.port` |
| 帧类型 | WebSocket **文本帧**，内容是 JSON | `MessageProtocolDecoder` / `MessageProtocolEncoder` |
| 单帧上限 | 65535 字节（HTTP 聚合器限制） | `HttpObjectAggregator(65535)` |
| 读空闲 | 60 秒无上行数据则服务端主动关闭 | `IdleStateHandler(60,0,0)` + `IMChannelHandler.userEventTriggered` |

连接建立后**不会有任何自动推送**，必须先发登录帧（`cmd=0`）。

---

## 2. 帧格式与指令总览

客户端与服务端收发统一为 `IMSendInfo`：

```json
{ "cmd": 0, "data": { } }
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `cmd` | int | 指令类型，见下表 |
| `data` | object / null | 指令数据；无数据时服务端返回 `null` |

`IMCmdType`（`im-common`）定义：

| cmd | 名称 | 方向 | 客户端是否发送 | 当前状态 |
|---|---|---|---|---|
| 0 | `LOGIN` | C → S，S → C 确认 | 是（首帧） | ✅ 校验 token、绑定 channel、写在线状态、回确认帧 |
| 1 | `HEART_BEAT` | C → S，S → C 确认 | 是（保活） | ✅ 回确认帧，累计心跳并按周期续期 |
| 2 | `FORCE_LOGOUT` | S → C | 否 | ✅ 异地登录时下发并立即关闭连接 |
| 3 | `PRIVATE_MESSAGE` | S → C | 否 | ✅ 私聊消息推送 |
| 4 | `GROUP_MESSAGE` | S → C | 否 | ⚠️ 处理器与结果回执消费已实现，但 im-server 无队列消费者，实际收不到（见 4.2） |
| 5 | `SYSTEM_MESSAGE` | S → C | 否 | ✅ 工厂已补分支，队列消费与推送可用（仅业务代码可触发，见 4.3） |

> 上行只应发送 `cmd=0` 和 `cmd=1`。`cmd=2/3/4/5` 的上行帧会走 `process(ctx, data)` 默认空实现，不产生任何效果；未定义的 `cmd` 会使 `IMCmdType.fromCode()` 返回 `null`，随后 `ProcessorFactory.createProcessor(null)` 在 `switch` 处抛 `NullPointerException`，由 `IMChannelHandler.exceptionCaught()` 捕获：用 `log.error(cause.getMessage())` 打印一行异常消息（**不打印堆栈**），随后调用 `ctx.close()` **关闭连接**。客户端收不到响应帧，只会观察到 `onclose`。日志/断连位置：`im-server/src/main/java/law/imserver/netty/IMChannelHandler.java:55` / `:57`。

---

## 3. 连接生命周期

### 3.1 登录（cmd=0）

请求帧：

```json
{
  "cmd": 0,
  "data": {
    "accessToken": "eyJ...",
    "devId": "web-001"
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `accessToken` | string | 是 | `POST /api/auth/login` 返回的 accessToken |
| `devId` | string | 否 | 设备标识，用于判定异地登录；同终端换设备会挤掉旧连接 |

服务端处理（`LoginMessageProcessor`）：

1. `JwtService.parseAccessToken()` 校验 RS256 签名、过期时间、`iss=im-platform`、`token_type=access`。
2. 校验失败：**直接关闭连接，不返回任何帧**（客户端只能观察到 `onclose`）。
3. 从 token 解析 `userId` 与 `terminal`；若 Redis 存在封禁标记 `im:user:denied:{userId}`，**同样直接关闭连接、不回帧**（当前只有刷新 token 时会清除该标记，尚无业务接口写入它）。
4. 检查 Redis `im:user:server_id:{userId}:{terminal}`：
   - 同一节点、同一 `devId`（或重复发登录帧）：不踢旧连接，继续绑定；
   - 同一节点、不同 `devId`：向旧连接发 `cmd=2`（`type=1` 异地登录）并关闭旧连接；
   - 不同节点：向旧节点队列 `im:user:force_logout:{serverId}` 投递强踢指令。
5. 绑定 `channel` 到 `UserChannelCtxMap(userId, terminal)`，写入 channel 属性 `USER_ID` / `TERMINAL_TYPE` / `DEVICE_ID` / `HEARTBEAT_TIMES=0`。
6. 写 Redis 在线标记 `im:user:server_id:{userId}:{terminal}` → 当前 `serverId`，**TTL 600 秒**。
7. 向 `im:user:event` 队列投递上线事件（`eventType=1`）。
8. 回确认帧。

成功响应：

```json
{ "cmd": 0, "data": null }
```

### 3.2 心跳（cmd=1）

请求帧（data 传空对象即可）：

```json
{ "cmd": 1, "data": {} }
```

响应帧：

```json
{ "cmd": 1, "data": null }
```

规则：
- 服务端 pipeline 配置了 **60 秒读空闲**；`IMChannelHandler.userEventTriggered` 已实现，超时会 `close()` 连接。
- 每收到一次心跳，channel 上的心跳计数 +1；**每 10 次心跳**将 Redis 在线标记 TTL 重置为 600 秒。
- 建议客户端 **30 秒**发一次心跳（保证 60 秒读空闲内一定有上行数据，也能及时续期）。
- 注意：心跳计数在登录时才初始化为 0，未登录直接发心跳会因属性为空而异常，且当前 `exceptionCaught` 中已启用 `ctx.close()`，异常会直接断开连接。

### 3.3 强制下线（cmd=2，S → C）

服务端下发后**立即关闭连接**：

```json
{
  "cmd": 2,
  "data": {
    "type": 1,
    "reason": null
  }
}
```

`data.type`（`IMForceLogoutType`）：`1` 异地登录被踢 / `2` 账号被封禁 / `3` 账号已注销；`reason` 为封禁等原因说明，可能为空。

触发来源：
- 同终端换设备登录（`LoginMessageProcessor` 直接下发）；
- 跨节点登录（经 `im:user:force_logout:{serverId}` 队列，由 `PullForceLogoutTask` → `ForceLogoutProcessor` 下发）；
- 业务侧可调用 `IMClient.forceLogout(userId, type, reason)`，目前没有对应 HTTP 接口。

### 3.4 断开连接

`IMChannelHandler.handlerRemoved` 会在连接断开时：
- 校验 Redis 记录的 `serverId` 与当前节点一致、且 channel id 与缓存中的一致（防止异地登录误删）；
- 移除 `UserChannelCtxMap` 中的 channel、删除 Redis 在线标记；
- 向 `im:user:event` 投递下线事件（`eventType=2`），业务侧 `UserEventListener` 收到后调用 `FriendService.sendOnlineStatus()`，广播 `online=false` 的好友状态帧（见 4.4）。

---

## 4. 服务端推送帧

### 4.1 私聊消息（cmd=3，S → C）

```json
{
  "cmd": 3,
  "data": {
    "id": 2115371098234567088,
    "localId": "2115370982613516290",
    "seqNo": 1,
    "sendId": 2115365991718952961,
    "recvId": 2115342677164277762,
    "content": "在吗？",
    "type": 0,
    "status": 0,
    "sendTime": 1760000000000,
    "deleted": false
  }
}
```

> 重要：`data` 就是业务消息体 `PrivateMessageVO` **本身**（`PrivateMessageProcessor` 直接把 `recvInfo.data` 写入帧），**不是** `IMRecvInfo`，因此帧里没有 `sender` / `receivers` / `serviceName` 这些字段。

`data` 字段说明：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | long | 消息 id（雪花，前端按字符串处理） |
| `localId` | string | 客户端生成 id，可用于去重 |
| `seqNo` | long | 会话内递增序号，用于排序 |
| `sendId` / `recvId` | long | 发送 / 接收用户 id |
| `content` / `type` | string / int | 内容与消息类型（见 platform 文档） |
| `status` | int | 0 等待推送 / 1 已送达 / 2 撤回 / 3 已读 |
| `sendTime` | long | 毫秒时间戳 |
| `deleted` | boolean | 是否删除 |

投递链路：`POST /message/private/send` 落库 → `IMClient.sendPrivateMessage()` 按接收方在线节点写入 `im:message:private:{serverId}` → `PullPrivateMessageTask` 消费（批量 100）→ `PrivateMessageProcessor` 按 `(userId, terminal)` 找到 channel → `writeAndFlush`。

- 接收方该终端不在线时找不到 channel，消息不会推送到 WebSocket；客户端上线后通过 `GET /message/private/loadOfflineMessage?minId=...` 补拉。
- 当 `IMPrivateMessage.sendResult=true` 时，推送结果写入 `im:result:private:{serviceName}` 队列，由 im-client 侧 `PrivateMessageResultResultTask` 消费并回调监听器（发送接口本身未设置为 false，默认 true）。
- 状态码：`0` 成功 / `1` 对方不在线 / `2` 未找到 channel / `9999` 未知异常（`IMSendCode`）。

### 4.2 群消息（cmd=4，S → C，仍收不到）

业务侧 `IMClient.sendGroupMessage()` 经 `IMSender` 按接收方 `(userId, terminal)` 的在线节点写入 `im:message:group:{serverId}`，支持 `recvIds`、`recvTerminals`、`sendToSelf` 与离线回执。

`GroupMessageProcessor.process()` **现已实现**：按 `(userId, terminal)` 找 channel，逐条 `writeAndFlush`；推送结果在 `ChannelFuture` 回调后异步写入 `im:result:group:{serviceName}`，按 `IMSendCode` 区分成功（`0`）、未找到 channel（`2`）、异常（`9999`）。

结果回执链路**已打通**：`im-client` 新增 `GroupMessageResultResultTask`（`@RedisMQListener`，批量 100）消费 `im:result:group:{serviceName}`，按接收方拆成 `IMSendResult` 后回调 `GROUP_MESSAGE` 类型的 `MessageListener`。

但消息下发链路仍未打通：

- `im-server` 中**没有监听 `im:message:group:*` 的 Pull 任务**，队列无人消费，处理器不会被调用；
- HTTP `POST /group/message/send` 仍是返回空 `GroupMessageVO` 的桩实现，不落库、不入队（请求体 `GroupMessageDTO`：`localId` / `groupId` / `content` / `type`，可选 `receipt`、`atUserIds`）。

因此客户端实际**收不到** `cmd=4` 的帧。一旦补上队列消费者，帧结构为 `{ "cmd": 4, "data": <GroupMessageVO> }`（`data` 即队列中的 `recvInfo.data`，无 `sender` / `receivers` 外层）。

### 4.3 系统消息（cmd=5，S → C，可用）

链路现已完整：`IMClient.sendSystemMessage()` → `IMSender` 按在线节点写 `im:message:system:{serverId}` → `PullSystemMessageTask`（批量 10）→ `ProcessorFactory`（已补 `SYSTEM_MESSAGE` 分支）→ `SystemMessageProcessor` 按 `(userId, terminal)` 找 channel 推送。

帧结构：

```json
{ "cmd": 5, "data": { "title": "系统通知", "content": "...", "bizType": 1 } }
```

`data` 是业务侧传入的原始数据，格式由业务定义。`sendResult=true` 时推送结果写入 `im:result:system:{serviceName}`，由 im-client 侧 `SystemMessageResultResultTask` 分发给 `SYSTEM_MESSAGE` 监听器。

目前**没有触发系统消息的 HTTP 接口**，只能由业务代码直接调用 `IMClient.sendSystemMessage()`。

### 4.4 好友上下线（复用 cmd=3，可用）

WS 登录/断开时投递的 `im:user:event` 事件，现由 `UserEventListener` 消费（上线 `ONLINE`、下线 `OFFLINE` 均处理），调用 `FriendService.sendOnlineStatus()` 广播给该用户全部好友的所有在线终端，最终以**私聊帧 `cmd=3`** 下发：

```json
{
  "cmd": 3,
  "data": {
    "sendId": 1001,
    "recvId": null,
    "type": 82,
    "content": "{\"userId\":1001,\"terminal\":0,\"online\":true}",
    "id": null,
    "localId": null,
    "seqNo": null,
    "status": null,
    "sendTime": null,
    "deleted": null
  }
}
```

关键点：

- `type=82` 对应 `MessageType.FRIEND_ONLINE`，`content` 是 `UserOnlineVO` 的 **JSON 字符串**（不是嵌套对象），字段为 `userId` / `terminal` / `online`。
- 该消息未落库，`id` / `localId` / `seqNo` 等字段为空；`sendResult=false`、`sendToSelf=false`。广播走新增的 `IMClient.sendBatchPrivateMessage()`（`IMBatchPrivateMessage`，`recvTerminals` 默认全部终端，`sender.terminal=UNKNOWN`）。
- 下线事件在 Redis 在线标记删除之后投递，因此好友收到的 `online=false`；上线事件在标记写入之后投递，`online=true`。
- 好友列表只取 `friend.user_id = 当前用户` 且未删除的记录（`loadAllFriendIds`）；单向好友关系不会双向广播。

---

## 5. 内部队列与 Redis Key（排障参考）

| Key | 用途 |
|---|---|
| `im:max_server_id` | im-server 节点 id 自增分配 |
| `im:user:server_id:{userId}:{terminal}` | 用户在线节点；实际 key 中 userId 带 hash tag `{userId}`，TTL 600s |
| `im:message:private:{serverId}` | 待推送私聊消息（im-platform → im-server） |
| `im:message:group:{serverId}` | 待推送群消息（当前无消费者） |
| `im:message:system:{serverId}` | 待推送系统消息（消费链路已打通） |
| `im:user:force_logout:{serverId}` | 跨节点强踢指令 |
| `im:user:event` | 上线/下线事件，业务侧监听并广播好友状态 |
| `im:result:private:{serviceName}` / `im:result:system:{serviceName}` | 推送结果回执（有消费者） |
| `im:result:group:{serviceName}` | 群消息推送结果（`GroupMessageResultResultTask` 已消费，批量 100，回调 `GROUP_MESSAGE` 监听器） |
| `im:user:denied:{userId}` | 封禁拒绝标记；WS 登录已校验，刷新 token 时会清理，暂无写入接口 |

---

## 6. 浏览器客户端示例

```js
const TOKEN = '<POST /api/auth/login 返回的 accessToken>';
const ws = new WebSocket('ws://localhost:19091/im');
let heartbeatTimer = null;

ws.onopen = () => {
  // 1. 首帧必须登录
  ws.send(JSON.stringify({
    cmd: 0,
    data: { accessToken: TOKEN, devId: 'web-001' }
  }));

  // 2. 30 秒心跳（服务端 60 秒读空闲会断开）
  heartbeatTimer = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ cmd: 1, data: {} }));
    }
  }, 30_000);
};

ws.onmessage = (event) => {
  const frame = JSON.parse(event.data);
  switch (frame.cmd) {
    case 0:
      console.log('WS 登录成功');
      break;
    case 1:
      // 心跳响应，无需处理
      break;
    case 2:
      console.warn('被强制下线', frame.data);
      ws.close(); // 服务端也会主动关闭
      break;
    case 3:
      // frame.data 即 PrivateMessageVO
      if (frame.data.type === 82) {
        // 好友上下线：content 是 JSON 字符串，需二次解析
        const status = JSON.parse(frame.data.content);
        console.log('好友状态', status.userId, status.terminal, status.online);
      } else {
        console.log('私聊消息', frame.data.localId, frame.data.content);
      }
      break;
    case 4:
      // 群消息（下发链路未通，补齐 im-server 的 im:message:group 消费者后可收到）
      console.log('群消息', frame.data);
      break;
    case 5:
      // 系统消息
      console.log('系统消息', frame.data);
      break;
    default:
      break;
  }
};

ws.onclose = () => {
  clearInterval(heartbeatTimer);
  // 重连后必须重新发送 cmd=0 登录帧
};

ws.onerror = (e) => console.error('WS 异常', e);
```

---

## 7. 实现状态与联调提示

| 能力 | 状态 | 说明 |
|---|---|---|
| 握手 `/im`、文本帧编解码 | ✅ | Netty pipeline 完整 |
| 登录校验与 channel 绑定 | ✅ | token 无效时静默关闭连接 |
| 异地登录强踢 | ✅ | 同节点直接下发，跨节点走队列 |
| 心跳响应与 60 秒空闲断线 | ✅ | 每 10 次心跳续期在线 TTL |
| 私聊推送 | ✅ | 队列消费 → channel 写入 |
| 好友上线/下线推送 | ✅ | 事件 → 好友列表 → 批量私聊 `cmd=3`，`type=82`，未落库 |
| 群消息推送 | ⚠️ | 处理器与结果回执消费均已实现，但 im-server 缺 `im:message:group:*` 消费者，HTTP 发送接口仍是桩实现 |
| 系统消息推送 | ✅ | 工厂/处理器/消费任务齐全，仅业务代码可触发 |
| 好友状态批量私聊 | ✅ | `IMClient.sendBatchPrivateMessage()`，好友上下线广播使用 |
| 封禁用户拒绝建连 | ⚠️ | WS 登录已校验 `im:user:denied`，但当前无写入该 key 的接口 |
| 未知 cmd | ⚠️ | `fromCode()` 返回 null → `switch` 空指针 → `IMChannelHandler.exceptionCaught()` 打印一行消息（无堆栈）、无响应帧，并调用 `ctx.close()` 断开连接 |

联调顺序建议：
1. `POST /api/auth/login` 拿到 accessToken；
2. 浏览器/脚本连 `ws://localhost:19091/im`，立即发 `cmd=0` 登录帧，确认收到 `{"cmd":0,"data":null}`；
3. 30 秒周期发 `cmd=1`，确认收到 `{"cmd":1,"data":null}`；
4. 两个用户分别建连并互相成为好友，调用 `POST /message/private/send`，接收方应收到 `cmd=3` 帧；
5. 好友上线/下线时，好友应收到 `cmd=3` 且 `data.type=82` 的状态帧，`content` 需二次 JSON 解析；
6. 系统消息只能在业务侧调用 `IMClient.sendSystemMessage()` 触发，接收方应收到 `cmd=5`；
7. 群消息目前即使调用 `IMClient.sendGroupMessage()` 也不会下发，先检查/补齐 `im:message:group:{serverId}` 消费者；
8. 若收不到，依次检查 Redis 在线 key、`im:message:private:{serverId}` 队列消费日志、接收方 `terminal` 是否与登录时一致。

HTTP 业务接口见同目录 `../platform/platform-api.md`。
