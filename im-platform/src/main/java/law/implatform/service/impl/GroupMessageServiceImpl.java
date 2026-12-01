package law.implatform.service.impl;

import cn.hutool.core.util.StrUtil;
import com.alibaba.fastjson.JSON;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import law.imclient.IMClient;
import law.imcommon.model.IMGroupMessage;
import law.imcommon.model.IMUserInfo;
import law.imcommon.model.UserSession;
import law.imcommon.util.CommaTextUtils;
import law.implatform.contant.Constant;
import law.implatform.contant.RedisKey;
import law.implatform.entity.GroupMember;
import law.implatform.entity.GroupMessage;
import law.implatform.enums.MessageStatus;
import law.implatform.enums.MessageType;
import law.implatform.exception.GlobalException;
import law.implatform.mapper.GroupMessageMapper;
import law.implatform.model.dto.GroupMessageDTO;
import law.implatform.model.vo.GroupMessageVO;
import law.implatform.service.GroupMemberService;
import law.implatform.service.GroupMessageService;
import law.implatform.util.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.aop.framework.AopContext;
import org.springframework.beans.BeanUtils;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class GroupMessageServiceImpl extends ServiceImpl<GroupMessageMapper, GroupMessage> implements GroupMessageService {

   private final RedisTemplate<String, Object> redisTemplate;
   private final RedissonClient redissonClient;
    private final GroupMemberService groupMemberService;
    private final IMClient imClient;

    @Override
    public GroupMessageVO sendMessage(GroupMessageDTO dto) {
        // 1. 验证消息
        validMessage(dto);
        // 2. 判断用户是否在群里
        UserSession session = SecurityUtils.getSession();
        GroupMember member = groupMemberService.findByGroupAndUserId(dto.getGroupId(), session.getUserId());
        if (Objects.isNull(member) || member.getQuit()) {
            throw new GlobalException("您已不在群聊里面，无法发送消息");
        }
        // 3. 排除自己
        List<Long> userIds = groupMemberService.findUserIdsByGroupId(dto.getGroupId());
        userIds = userIds.stream().filter(f -> !session.getUserId().equals(f)).toList();
        // 4. 保存消息
        GroupMessage message = new GroupMessage();
        BeanUtils.copyProperties(dto, message);
        message.setSendId(session.getUserId());
        message.setSendTime(new Date());
        message.setSendNickName(member.getShowNickName());
        message.setAtUserIds(CommaTextUtils.asText(dto.getAtUserIds()));
        message.setStatus(MessageStatus.PENDING.code());
        // 保存消息(走代理触发分布式锁)
        GroupMessageServiceImpl proxy = (GroupMessageServiceImpl) AopContext.currentProxy();
        proxy.saveMessage(message);
        // 5. 推送群聊消息
        GroupMessageVO vo = convert(message);
        IMGroupMessage<GroupMessageVO> sendMessage = new IMGroupMessage<>();
        sendMessage.setSender(new IMUserInfo(session.getUserId(), session.getTerminal()));
        sendMessage.setRecvIds(userIds);
        sendMessage.setData(vo);
        imClient.sendGroupMessage(sendMessage);
        log.info("发送群聊消息,发送id:{},群聊id:{},内容:{}", session.getUserId(), dto.getGroupId(), dto.getContent());
        return vo;
    }

    @Override
    public List<GroupMessageVO> loadOffineMessage(Long minId) {
        return List.of();
    }

    @Override
    public void saveMessage(GroupMessage message) {
        // 判断消息
        if (StrUtil.isEmpty(message.getLocalId())) {
            message.setLocalId(IdWorker.getIdStr());
        }

        message.setSeqNo(getNextSeqNo(message.getGroupId()));
        save(message);
        // 记录消息最大id
        String key = StrUtil.join(":", RedisKey.IM_GROUP_MESSAGE_MAX_ID, message.getGroupId());
        redisTemplate.opsForValue().set(key, message.getId(), Constant.MAX_OFFLINE_MESSAGE_DAYS, TimeUnit.DAYS);
    }

    private GroupMessageVO convert(GroupMessage message) {
        // 不填充无意义的字段，尽可能压缩报文体积
        GroupMessageVO vo = new GroupMessageVO();
        vo.setId(message.getId());
        vo.setSeqNo(message.getSeqNo());
        vo.setLocalId(message.getLocalId());
        vo.setGroupId(message.getGroupId());
        vo.setContent(message.getContent());
        vo.setSendTime(message.getSendTime());
        vo.setSendId(message.getSendId());
        vo.setSendNickName(message.getSendNickName());
        vo.setType(message.getType());
        vo.setStatus(message.getStatus());
        if (StrUtil.isNotEmpty(message.getAtUserIds())) {
            List<String> ids = CommaTextUtils.asList(message.getAtUserIds());
            vo.setAtUserIds(ids.stream().map(Long::parseLong).collect(Collectors.toList()));
        }
        if (message.getReceipt()) {
            vo.setReceipt(true);
            vo.setReceiptOk(message.getReceiptOk());
            vo.setReadedCount(0);
        }
        return vo;
    }

    // 验证群聊参数
    private void validMessage(GroupMessageDTO dto) {
        if (MessageType.TEXT.code().equals(dto.getType()) && dto.getContent().length() > Constant.MAX_MESSAGE_LENGTH) {
            throw new GlobalException(String.format("消息长度不能大于%s个字符", Constant.MAX_MESSAGE_LENGTH));
        }
        try {
            // 非文字消息-保证数据格式是json,防止前端报错
            if (!MessageType.TEXT.code().equals(dto.getType())) {
                JSON.parse(dto.getContent());
            }
        } catch (Exception e) {
            throw new GlobalException("消息格式异常");
        }
    }

    // 获取序列号
    private Long getNextSeqNo(Long groupId) {
        String key = StrUtil.join(":", RedisKey.IM_GROUP_MESSAGE_MAX_SEQ, groupId);
        Long seqNo = redisTemplate.opsForValue().increment(key);
        if (seqNo > 1L) {
            return seqNo;
        }
        redisTemplate.delete(key);
        RLock lock = redissonClient.getLock(RedisKey.IM_LOCK_GROUP_MESSAGE_MAX_SEQ);
        lock.lock();
        try {
            //Double check 防止第一次执行时，还没上锁
            if (redisTemplate.hasKey(key)) {
                return redisTemplate.opsForValue().increment(key);
            }
            // 查询最后一条数据
            LambdaQueryWrapper<GroupMessage> wrapper = Wrappers.lambdaQuery();
            wrapper.eq(GroupMessage::getGroupId, groupId);
            wrapper.orderByDesc(GroupMessage::getSeqNo);
            wrapper.last("limit 1");
            GroupMessage lastMessage = this.getOne(wrapper);
            seqNo = 1L;
            if (!Objects.isNull(lastMessage) && !Objects.isNull(lastMessage.getSeqNo())) {
                seqNo += lastMessage.getSeqNo();
            }
            // 缓存最新的序列号
            redisTemplate.opsForValue().set(key, seqNo);
            return seqNo;
        } finally {
            lock.unlock();
        }
    }
}
