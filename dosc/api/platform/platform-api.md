# LawIM 平台 HTTP 接口文档（im-platform）

> 本文依据当前源码整理，对应模块：`im-platform`。源码入口：`im-platform/src/main/java/law/implatform/controller/`。
> 服务端口：`19090`（`im-platform/src/main/resources/application.yml`），默认地址 `http://localhost:19090`。

---

## 1. 通用约定

### 1.1 统一响应结构 `R<T>`

所有接口（包括鉴权失败、框架级错误）都返回同一个 JSON 结构（`im-common` 的 `law.imcommon.util.R`）：

```json
{
  "code": 200,
  "message": "操作成功",
  "data": null,
  "timestamp": 1760000000000
}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `code` | int | 业务状态码，见 1.3 |
| `message` | string | 提示信息 |
| `data` | T | 业务数据，可能为 `null` |
| `timestamp` | long | 服务端毫秒时间戳 |

### 1.2 鉴权

- 除白名单外所有接口要求请求头：`Authorization: Bearer <accessToken>`。
- 白名单（见 `SecurityConfig`）：`/api/auth/**`、`/public/**`、`/error` 及错误转发。
- accessToken / refreshToken 均为 **RS256 签名 JWT**，签发方 `im-platform` 持有私钥，`im-server` 只用公钥验签。

| claim | 说明 |
|---|---|
| `iss` | `im-platform` |
| `sub` | userId（字符串） |
| `iat` / `exp` | 签发 / 过期时间 |
| `token_type` | `access` 或 `refresh`，两类 token 不可混用 |
| `terminal` | 登录终端：`0` web / `1` app / `2` pc |
| `userName` / `nickName` | 登录时的用户快照 |

有效期（`application.yml`）：accessToken **1800 秒**，refreshToken **604800 秒（7 天）**。
刷新接口用独立的 `refreshToken` 请求头，不是 `Authorization`。

缺失或无效 token 时 HTTP `401`：

```json
{ "code": 401, "message": "未登录或登录已过期", "data": null, "timestamp": 1760000000000 }
```

> 注意：`SecurityConfig` 中未配置 CORS。浏览器跨域调用需由网关/本地代理转发。

### 1.3 状态码与错误约定

| `code` | HTTP | 含义 |
|---|---|---|
| 200 | 200 | 成功 |
| 400 | 400 | 参数校验失败 / 缺少参数或请求头 / 请求体格式错误 |
| 401 | 401 | 未登录、token 无效或过期 |
| 403 | 403 | 无访问权限 |
| 404 | 404 | 路径不存在 |
| 405 | 405 | 请求方法不支持 |
| 415 | 415 | Content-Type 不支持 |
| 500 | 200 | 业务失败（`R.fail()` 或 `new GlobalException(String)`） |
| 10001 | 200 | 密码不正确（`ResultCode.PASSWOR_ERROR`） |

约定来自 `GlobalExceptionHandler`：
- `throw new GlobalException(...)` → **HTTP 200**，`code`/`message` 取自异常本身；`new GlobalException(String)` 的 `code` 固定为 `500`。
- `R.fail(...)` → **HTTP 200**，`code` 由调用处指定。
- 框架级异常（参数校验、JSON 解析、404/405/415）→ HTTP 状态与 `body.code` 一致。

### 1.4 其他约定

- **雪花 ID**：`id`、`userId`、`groupId` 等长整型超出 JS 安全整数范围，前端请按字符串处理。
- **时间**：`PrivateMessageVO` / `GroupMessageVO` 的 `sendTime` 使用 `DateToLongSerializer`，输出**毫秒时间戳**；其余 `Date` 字段按 Jackson 默认序列化。
- **防重复提交**：标注 `@RepeatSubmit` 的接口由 `RepeatSubmitAspect` 用 Redis `SETNX` 拦截，同一用户 + URL + 参数在 **5 秒**内重复提交返回 HTTP 200 / `code=500` / `message=请勿提交重复请求`。
- **当前登录用户**一律从 JWT 解析（`SecurityUtils.getSession()`），不接受前端传 userId。
- 接口实现状态标记：✅ 已实现、⚠️ 桩实现（返回成功但无实际业务）、❌ 未落地。

---

## 2. 接口总览

| 分组 | 方法 | 路径 | 鉴权 | 状态 |
|---|---|---|---|---|
| 认证 | POST | `/api/auth/login` | 否 | ✅ |
| 认证 | POST | `/api/auth/register` | 否 | ✅ |
| 认证 | PUT | `/api/auth/refreshToken` | 否（传 refreshToken 头） | ✅ |
| 用户 | PUT | `/api/user/update-pwd` | 是 | ⚠️ 空实现 |
| 用户 | GET | `/api/user/self` | 是 | ✅ |
| 用户 | GET | `/api/user/terminal/online` | 是 | ⚠️ 返回 `[]` |
| 用户 | GET | `/api/user/find/{id}` | 是 | ✅ |
| 用户 | GET | `/api/user/find/username/{username}` | 是 | ✅ |
| 用户 | PUT | `/api/user/update` | 是 | ⚠️ 空实现 |
| 用户 | GET | `/api/user/search` | 是 | ⚠️ 返回 `[]` |
| 好友 | GET | `/api/friend/list` | 是 | ✅ |
| 好友 | GET | `/api/friend/find/{friendId}` | 是 | ✅ |
| 好友 | POST | `/api/friend/request/add` | 是 | ✅ |
| 好友 | POST | `/api/friend/request/handle` | 是 | ✅ |
| 好友 | GET | `/api/friend/request/list` | 是 | ✅ |
| 私聊 | POST | `/message/private/send` | 是 | ✅ |
| 私聊 | GET | `/message/private/loadOfflineMessage` | 是 | ✅ |
| 群聊 | POST | `/group/new` | 是 | ✅ |
| 群聊 | POST | `/group/edit` | 是 | ⚠️ 返回 `data:null` |
| 群聊 | DELETE | `/group/delete/{groupId}` | 是 | ⚠️ 未真正解散 |
| 群聊 | DELETE | `/group/quit/{groupId}` | 是 | ⚠️ 直接返回成功 |
| 群聊 | GET | `/group/find/{groupId}` | 是 | ⚠️ 返回 `data:null` |
| 群聊 | GET | `/group/list` | 是 | ⚠️ 返回 `[]` |
| 群消息 | POST | `/group/message/send` | 是 | ⚠️ 返回空对象 |

---

## 3. 认证接口（AuthController）

基础路径：`/api/auth`，全部放行，无需 token。

### 3.1 登录 `POST /api/auth/login`

请求体 `LoginDTO`：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `terminal` | int | 是 | 0 web / 1 app / 2 pc，校验范围 0~2 |
| `username` | string | 是 | 账号 |
| `password` | string | 是 | 密码明文，服务端 BCrypt 校验 |

```json
{ "terminal": 0, "username": "chat1", "password": "Passw0rd!" }
```

响应 `R<LoginVO>`：

| 字段 | 类型 | 说明 |
|---|---|---|
| `accessToken` | string | 业务请求与 WebSocket 登录使用 |
| `accessTokenExpiresIn` | int | 默认 1800 |
| `refreshToken` | string | 仅用于刷新 |
| `refreshTokenExpiresIn` | int | 默认 604800 |

```json
{
  "code": 200,
  "message": "操作成功",
  "data": {
    "accessToken": "eyJ...",
    "accessTokenExpiresIn": 1800,
    "refreshToken": "eyJ...",
    "refreshTokenExpiresIn": 604800
  },
  "timestamp": 1760000000000
}
```

失败场景：

| 场景 | HTTP | code | message |
|---|---|---|---|
| 参数缺失 / terminal 越界 | 400 | 400 | 如「账号不能为空」「登录终端类型取值范围:0,2」 |
| 账号不存在 / 密码错误 | 200 | 10001 | 密码不正确 |
| 账号被封禁 | 200 | 500 | 您的账号因'xxx'被管理员封禁,请联系客服! |

### 3.2 注册 `POST /api/auth/register`

请求体 `RegisterDTO`：`nickName` ≤20、`username` ≤20、`password` 5~20 字符。

```json
{ "nickName": "会话1", "username": "chat1", "password": "Passw0rd!" }
```

响应 `R<String>`：`data` 为新用户 id（字符串）。账号已存在 → HTTP 200 / `code=500` / `账号已存在`。

### 3.3 刷新 Token `PUT /api/auth/refreshToken`

请求头：`refreshToken: <登录返回的 refreshToken>`（不是 `Authorization`）。

成功响应结构同登录，返回**新的 accessToken 和 refreshToken**，旧 token 不续期，客户端需整体替换。刷新成功会删除 Redis 中的 `im:user:denied:{userId}` 标记。

| 场景 | HTTP | code | message |
|---|---|---|---|
| 缺少请求头 | 400 | 400 | 缺少请求头: refreshToken |
| refreshToken 无效 / 过期 / 类型不对 | 200 | 401 | 您的登录信息已过期，请重新登录 |
| 用户不存在 | 200 | 500 | 用户不存在 |
| 账号被封禁 | 200 | 500 | 您的账号因'xxx'被管理员封禁,请联系客服! |

---

## 4. 用户接口（UserController）

基础路径：`/api/user`，全部需要 `Authorization: Bearer <accessToken>`。

### 4.1 `UserVO` 字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | long | 用户 id |
| `userName` / `nickName` | string | 账号 / 昵称，≤20 |
| `sex` | int | 0 男 / 1 女 |
| `type` | int | 1 普通用户 / 2 审核账户 |
| `signature` | string | 个性签名，≤128 |
| `headImage` / `headImageThumb` | string | 头像 / 缩略图 |
| `online` | boolean | 是否在线（`imClient.isOnline(id)` 实时查询 Redis） |
| `isBanned` / `reason` | boolean / string | 封禁标记与原因 |

### 4.2 修改密码 `PUT /api/user/update-pwd`

请求体：`{ "oldPassword": "Passw0rd!", "newPassword": "NewPassw0rd!" }`
响应：`R.success()`。
⚠️ 当前 `UserServiceImpl.modifyPassword()` 只打印日志，不修改密码。

### 4.3 获取当前用户 `GET /api/user/self`

无参数，用户身份取自 JWT。成功返回 `R<UserVO>`；用户已不存在时 `data: null`。

### 4.4 查询在线终端 `GET /api/user/terminal/online?userIds=1,2,3`

参数 `userIds` 必填，逗号分隔。响应 `R<List<OnlineTerminalVO>>`，元素结构 `{ "userId": 1, "terminals": [0, 2] }`。
⚠️ 当前实现固定返回 `[]`。

### 4.5 按 id 查询 `GET /api/user/find/{id}`

路径参数 `id` 为 long。成功返回 `R<UserVO>`；`id` 非数字 → HTTP 400 / `参数类型错误: id`；用户不存在 → `data: null`。

### 4.6 按账号查询 `GET /api/user/find/username/{username}`

路径参数 `username`。成功返回 `R<UserVO>`；不存在 → HTTP 200 / `code=500` / `用户不存在`。

### 4.7 修改用户信息 `PUT /api/user/update`

请求体 `UserVO`，`@Valid` 要求 `id`、`userName`、`nickName` 非空，其余字段可选。
⚠️ 当前 `UserServiceImpl.update()` 只打印日志，不落库。

### 4.8 搜索用户 `GET /api/user/search?name=会话`

参数 `name` 必填。响应 `R<List<UserVO>>`。⚠️ 当前固定返回 `[]`。

---

## 5. 好友接口（FriendController）

基础路径：`/api/friend`。好友关系是**双向两条记录**（A→B、B→A），由服务端写入。

### 5.1 `FriendVO`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | long | **好友的用户 id**，非关系记录 id |
| `nickName` / `headImage` | string | 好友昵称 / 头像缩略图 |
| `isDnd` / `isTop` / `deleted` | boolean | 免打扰 / 置顶 / 已删除 |
| `version` | long | 关系记录版本号，用于增量同步 |

### 5.2 好友列表 `GET /api/friend/list?version=0`

`version` 可选，默认 `0`（全量）。查询条件：`user_id = 当前用户 AND version > version`。

```json
{
  "code": 200,
  "message": "操作成功",
  "data": [
    { "id": 2115342677164277762, "nickName": "会话1", "headImage": "", "isDnd": false, "isTop": false, "deleted": false, "version": 12 }
  ],
  "timestamp": 1760000000000
}
```

要点：
- **不过滤已删除记录**：被删除好友以 `deleted: true` 返回，客户端据此删本地缓存。
- 结果无排序，需要稳定顺序请客户端自行处理。
- `version` 是 Redis `im:friend:max_version` 全局递增计数器，只用于变更检测，不可当序号。

### 5.3 好友详情 `GET /api/friend/find/{friendId}`

返回单个 `FriendVO`。不存在关系 → HTTP 200 / `code=500` / `对方不是您的好友`；该查询同样不过滤 `deleted`。

### 5.4 发起好友申请 `POST /api/friend/request/add` 🔒

请求体 `FriendRequestAddBTO`：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `toUserId` | long | 是 | 被申请人用户 id |
| `message` | string | 否 | 申请留言 |

```json
{ "toUserId": 2115342677164277762, "message": "你好，我是chat1" }
```

服务端行为：
1. 不能加自己；已有申请（同 from/to）直接成功返回，不重复创建；已是好友则报「好友已存在」。
2. 写入 `im_friend_request`，状态 `0`（待处理）。
3. 落库一条 `type=85`（好友申请）私聊消息并向对方推送，内容固定为「收到好友请求」。

| 场景 | HTTP | code | message |
|---|---|---|---|
| 加自己 | 200 | 500 | 不允许添加自己为好友 |
| 已是好友 | 200 | 500 | 好友已存在 |
| 5 秒内重复提交 | 200 | 500 | 请勿提交重复请求 |
| `toUserId` 缺失 | 400 | 400 | 好友id不能为空 |

### 5.5 处理好友申请 `POST /api/friend/request/handle` 🔒

请求体 `FriendRequestHandleBTO`：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `fromUserId` | long | 是 | 申请人用户 id |
| `status` | int | 是 | `1` 通过、`2` 拒绝 |

```json
{ "fromUserId": 2115342677164277762, "status": 1 }
```

- `status=1`：调用 `addFriend(fromUserId, 当前用户)`，双向绑定好友关系，并给双方推送 `type=21` 提示消息「你们已成为好友，现在可以开始聊天了」。
- `status=2`：仅删除申请记录。
- 无论通过或拒绝，最后都会删除该申请记录。

### 5.6 好友申请列表 `GET /api/friend/request/list`

返回 `R<List<FriendRequest>>`，元素字段：`id`、`fromUserId`、`toUserId`、`message`、`status`、`applyTime`、`handleTime`、`version`。

> 当前查询条件是 `from_user_id = 当前用户`，即返回**我发出的申请**；若要展示「收到的申请」需注意这一实现现状。

---

## 6. 私聊消息接口（PrivateMessageController）

基础路径：`/message/private`，需要登录。

### 6.1 发送消息 `POST /message/private/send` 🔒

请求体 `PrivateMessageDTO`：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `localId` | string | 是 | 前端雪花算法生成的本地消息 id |
| `recvId` | long | 是 | 接收方用户 id |
| `content` | string | 是 | 内容；文字 ≤1024 字符，非文字需为合法 JSON |
| `type` | int | 是 | 消息类型，见下表 |

```json
{ "localId": "2115370982613516290", "recvId": 2115342677164277762, "content": "在吗？", "type": 0 }
```

消息类型 `MessageType`（当前枚举）：

| 值 | 含义 | 值 | 含义 |
|---|---|---|---|
| 0 | 文字 | 85 | 好友申请 |
| 10 | 撤回 | 86 | 好友申请通过 |
| 21 | 文字提示 | 87 | 好友申请被拒绝 |
| 80 | 新增好友 | 90 | 新增群聊 |
| 81 | 删除好友 | 91 | 删除群聊 |
| 82 | 好友在线状态变化 | 92 | 群聊免打扰 |
| 83 | 好友免打扰 | 93 | 群聊会话置顶 |
| 84 | 好友会话置顶 | | |

编码规则见 `MessageType` 注释：`0-9` 实际消息、`10-19` 状态类、`20-29` 提示类、`80-89` 好友变化、`90-99` 群聊变化、`100+` RTC 信令。

响应 `R<PrivateMessageVO>`：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | long | 消息 id（雪花） |
| `localId` | string | 回传本地 id |
| `seqNo` | long | 会话内递增序号 |
| `sendId` / `recvId` | long | 发送 / 接收用户 id |
| `content` / `type` | string / int | 内容与类型 |
| `status` | int | 0 等待推送 / 1 已送达 / 2 撤回 / 3 已读 |
| `sendTime` | long | 毫秒时间戳 |
| `deleted` | boolean | 是否删除 |

服务端流程：参数校验 → 好友关系校验 → 生成 `convKey = min(sendId,recvId)_max(sendId,recvId)` → Redis 分配 `seqNo`（Redisson 锁兜底）→ 落库（`status=0`）→ 按接收方所在节点投递到 `im:message:private:{serverId}` → 由 im-server 推 WebSocket。

| 场景 | HTTP | code | message |
|---|---|---|---|
| 字段为空 / content 超 1024 | 400 | 400 | 如「本地消息id不可为空」「内容长度不得大于1024」 |
| 文字超长（service 校验） | 200 | 500 | 消息长度不能大于1024个字符 |
| 非文字类型 content 非 JSON | 200 | 500 | 消息格式异常 |
| 不是好友 | 200 | 500 | 您已不是对方好友，无法发送消息 |
| 5 秒内重复提交 | 200 | 500 | 请勿提交重复请求 |

### 6.2 拉取离线消息 `GET /message/private/loadOfflineMessage?minId=0`

参数 `minId` 必填（long），表示只拉取 id 大于该值的消息。

行为：
- 查询 `id > minId`、`sendTime >= 当前时间 - 60 天`、且 `sendId` 或 `recvId` 为当前用户的消息；
- 最多 10000 条（达到上限时会为尚无消息的会话补齐各自最后一条），最终按 `id` **升序**返回；
- 将其中「发给当前用户且状态为 0」的消息更新为 `1`（已送达）；
- `deleted` 过滤尚未实现。

响应：`R<List<PrivateMessageVO>>`，元素结构同 6.1。

---

## 7. 群聊接口（GroupController）

基础路径：`/group`，需要登录。当前仅「创建群聊」完整落地，其余多为桩实现。

### 7.1 创建群聊 `POST /group/new` 🔒

请求体 `GroupNewDTO`：`userIds` 必填，非空，长度 1~100（注解提示文案写的是「一次最多选择50位好友」，以实际 `max=100` 为准）。

```json
{ "userIds": [2115342677164277762, 2115342678234567088] }
```

服务端行为：
- 自动排除自己，至少需邀请 1 人；总人数不得超过 `MAX_GROUP_MEMBER=3000`；
- 所有被邀请者必须都是当前用户的好友，否则报「部分用户不是您的好友，邀请失败」；
- 群名由各方昵称用「、」拼接，超过 32 字符截断；
- 保存群与群成员（成员版本取 Redis `im:group:member:max_version`），群主为当前用户；
- 向自己其他终端及其他邀请用户推送 `type=90`（新增群聊）消息，并落库+推送一条 `type=21` 提示消息。

响应 `R<GroupVO>`：

| 字段 | 说明 |
|---|---|
| `id` / `name` / `ownerId` | 群 id / 群名 / 群主 id |
| `headImage` / `headImageThumb` / `notice` | 头像 / 缩略图 / 群公告 |
| `remarkGroupName` / `remarkNickName` | 群名备注 / 群内昵称备注 |
| `showGroupName` / `showNickName` | 实际展示的群名 / 昵称 |
| `dissolve` / `quit` / `isBanned` / `reason` | 解散 / 退出 / 封禁 / 原因 |
| `isDnd` / `isTop` / `version` | 免打扰 / 置顶 / 版本号 |

### 7.2 其余群接口

| 接口 | 当前行为 |
|---|---|
| `POST /group/edit` | `GroupServiceImpl.updateGroup()` 仅打印日志，返回 `data: null` |
| `DELETE /group/delete/{groupId}` | `deleteGroup()` 仅打印日志并检查缓存，不做真正解散；群不存在会触发空指针，返回 `code=500` |
| `DELETE /group/quit/{groupId}` | Controller 直接返回成功，未调用 service |
| `GET /group/find/{groupId}` | `findGroupById()` 固定返回 `null`，即 `data: null`；内部另有 `findById()` 已实现，但未接到该接口 |
| `GET /group/list?version=0` | 固定返回 `[]` |

以上接口（除查询类）均标注 `@RepeatSubmit`。

### 7.3 发送群消息 `POST /group/message/send` ⚠️

请求体 `GroupMessageDTO`：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `localId` | string | 是 | 本地消息 id |
| `groupId` | long | 是 | 群 id |
| `content` | string | 是 | 内容，≤1024 字符 |
| `type` | int | 是 | 消息类型 |
| `receipt` | boolean | 否 | 是否回执，默认 false |
| `atUserIds` | long[] | 否 | 被 @ 用户，最多 20 人 |

```json
{ "localId": "2115370982613516291", "groupId": 1001, "content": "大家好", "type": 0, "receipt": false, "atUserIds": [] }
```

⚠️ 当前 Controller 未调用任何 service，直接 `R.success(new GroupMessageVO())`，即返回字段全为 `null`（`readedCount=0`）的空对象；不落库、不推送。

---

## 8. 联调示例

```bash
BASE=http://localhost:19090

# 登录
TOKEN=$(curl -s -X POST "$BASE/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"terminal":0,"username":"chat1","password":"Passw0rd!"}' | jq -r .data.accessToken)

# 当前用户
curl "$BASE/api/user/self" -H "Authorization: Bearer $TOKEN"

# 发起好友申请
curl -X POST "$BASE/api/friend/request/add" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"toUserId":2115342678234567088,"message":"你好"}'

# 同意好友申请
curl -X POST "$BASE/api/friend/request/handle" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"fromUserId":2115342678234567088,"status":1}'

# 增量拉好友
curl "$BASE/api/friend/list?version=0" -H "Authorization: Bearer $TOKEN"

# 发私聊消息
curl -X POST "$BASE/message/private/send" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"localId":"2115370982613516290","recvId":2115342678234567088,"content":"在吗？","type":0}'

# 拉离线消息
curl "$BASE/message/private/loadOfflineMessage?minId=0" -H "Authorization: Bearer $TOKEN"

# 创建群聊
curl -X POST "$BASE/group/new" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"userIds":[2115342678234567088]}'
```

WebSocket 连接与推送见同目录 `../websocket/websocket-api.md`。
