package law.implatform.service.impl;

import cn.hutool.core.util.StrUtil;
import com.alibaba.fastjson.JSON;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import law.imclient.IMClient;
import law.imcommon.enums.IMTerminalType;
import law.imcommon.model.IMBatchPrivateMessage;
import law.imcommon.model.IMPrivateMessage;
import law.imcommon.model.IMUserInfo;
import law.imcommon.model.UserSession;
import law.implatform.annotation.RedisLock;
import law.implatform.contant.RedisKey;
import law.implatform.entity.Friend;
import law.implatform.entity.PrivateMessage;
import law.implatform.entity.User;
import law.implatform.enums.MessageStatus;
import law.implatform.enums.MessageType;
import law.implatform.exception.GlobalException;
import law.implatform.mapper.FriendMapper;
import law.implatform.mapper.UserMapper;
import law.implatform.model.dto.FriendDndDTO;
import law.implatform.model.dto.FriendTopDTO;
import law.implatform.model.vo.FriendVO;
import law.implatform.model.vo.PrivateMessageVO;
import law.implatform.model.vo.UserOnlineVO;
import law.implatform.util.SecurityUtils;
import law.implatform.service.FriendService;
import law.implatform.service.PrivateMessageService;
import law.implatform.util.ConvUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.aop.framework.AopContext;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class FriendServiceImpl extends ServiceImpl<FriendMapper, Friend> implements FriendService {

    private final FriendMapper friendMapper;
    private final UserMapper userMapper;
    private final RedisTemplate<String, Object> redisTemplate;
    private final IMClient imClient;

    @Lazy
    @Autowired
    private PrivateMessageService privateMessageService;


    @Override
    public void sendOnlineStatus(Long userId, Integer terminal) {
        // 推送在线状态给所有好友
        log.info("【im-platform】Friend, 收到用户状态: userId: {}, 终端: {}", userId, terminal);
        List<Long> friendIds = loadAllFriendIds(userId);
        UserOnlineVO vo = new UserOnlineVO();
        vo.setUserId(userId);
        vo.setTerminal(terminal);
        vo.setOnline(imClient.isOnline(userId, IMTerminalType.fromCode(terminal)));

        // 广播给所有好友
        PrivateMessageVO msgInfo = new PrivateMessageVO();
        msgInfo.setSendId(userId);
        msgInfo.setType(MessageType.FRIEND_ONLINE.code());
        msgInfo.setContent(JSON.toJSONString(vo));
        IMBatchPrivateMessage<PrivateMessageVO> sendMessage = new IMBatchPrivateMessage<>();
        sendMessage.setSender(new IMUserInfo(userId, IMTerminalType.UNKNOW.code()));
        sendMessage.setRecvIds(friendIds);
        sendMessage.setData(msgInfo);
        sendMessage.setSendResult(false);
        sendMessage.setSendToSelf(false);
        imClient.sendBatchPrivateMessage((sendMessage));
    }

    @Override
    public void sendOnlineStatus(Long userId, Long friendId, Integer terminal) {
        UserOnlineVO vo = new UserOnlineVO();
        vo.setUserId(userId);
        vo.setTerminal(terminal);
        vo.setOnline(imClient.isOnline(userId, IMTerminalType.fromCode(terminal)));
        PrivateMessageVO msgInfo = new PrivateMessageVO();
        msgInfo.setSendId(userId);
        msgInfo.setRecvId(friendId);
        msgInfo.setSendTime(new Date());
        msgInfo.setType(MessageType.FRIEND_ONLINE.code());
        msgInfo.setContent(JSON.toJSONString(vo));
        IMPrivateMessage<PrivateMessageVO> sendMessage = new IMPrivateMessage<>();
        sendMessage.setSender(new IMUserInfo(userId, IMTerminalType.UNKNOW.code()));
        sendMessage.setRecvId(friendId);
        sendMessage.setData(msgInfo);
        sendMessage.setSendResult(false);
        sendMessage.setSendToSelf(false);
        imClient.sendPrivateMessage(sendMessage);
    }

    @Override
    public void setTop(FriendTopDTO dto) {
        Long userId = SecurityUtils.getUserId();
        LambdaUpdateWrapper<Friend> wrapper = Wrappers.lambdaUpdate();
        wrapper.eq(Friend::getUserId, userId);
        wrapper.eq(Friend::getFriendId, dto.getFriendId());
        wrapper.set(Friend::getIsTop, dto.getIsTop());
        wrapper.set(Friend::getVersion, getNextVersion());
        this.update(wrapper);
        // 推送同步消息
        sendSyncTopMessage(dto.getFriendId(), dto.getIsTop());
    }

    @Override
    public void setDnd(FriendDndDTO dto) {
        Long userId = SecurityUtils.getUserId();
        LambdaUpdateWrapper<Friend> wrapper = Wrappers.lambdaUpdate();
        wrapper.eq(Friend::getUserId, userId);
        wrapper.eq(Friend::getFriendId, dto.getFriendId());
        wrapper.set(Friend::getIsDnd, dto.getIsDnd());
        wrapper.set(Friend::getVersion, getNextVersion());
        this.update(wrapper);
        // 推送同步消息
        sendSyncDndMessage(dto.getFriendId(), dto.getIsDnd());
    }


    private List<Long> loadAllFriendIds(Long userId) {
        LambdaQueryWrapper<Friend> wrapper = Wrappers.lambdaQuery();
        wrapper.eq(Friend::getUserId, userId);
        wrapper.eq(Friend::getDeleted, false);
        wrapper.select(Friend::getFriendId);
        List<Friend> friends = this.list(wrapper);
        return friends.stream().map(Friend::getFriendId).collect(Collectors.toList());
    }

    @Override
    // @Cacheable(cacheNames = "im:cache:friend", key =  "#userId1+':'+#userId2")
    public Boolean isFriend(Long userId1, Long userId2) {
        // 是否是好友
        LambdaQueryWrapper<Friend> wrapper = new LambdaQueryWrapper();
        wrapper.eq(Friend::getUserId, userId1);
        wrapper.eq(Friend::getFriendId, userId2);
        wrapper.eq(Friend::getDeleted, false);
        return friendMapper.exists(wrapper);
    }

    @Override
    public List<FriendVO> findFriends(Long version) {
        // 查询当前用户的所有好友
        Long userId = SecurityUtils.getUserId();
        LambdaQueryWrapper<Friend> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(Friend::getUserId, userId);
        queryWrapper.gt(version > 0, Friend::getVersion, version);
        List<Friend> friends = friendMapper.selectList(queryWrapper);
        return friends.stream().map(this::convert).collect(Collectors.toList());
    }

    @Override
    public FriendVO findFriend(Long friendId) {
        // 查询指定的某个好友信息
        UserSession session = SecurityUtils.getSession();
        LambdaQueryWrapper<Friend> wrapper = Wrappers.lambdaQuery();
        wrapper.eq(Friend::getUserId, session.getUserId());
        wrapper.eq(Friend::getFriendId, friendId);
        Friend friend = this.getOne(wrapper);
        if (Objects.isNull(friend)) {
            throw new GlobalException("对方不是您的好友");
        }
        return convert(friend);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @RedisLock(prefixKey = RedisKey.IM_LOCK_FRIEND_ADD,
            key = "T(law.implatform.util.ConvUtil).buildConvKey(#userId, #friendId)")
    public void addFriend(Long userId, Long friendId) {
        log.info("【im-platform】【FriendService】【添加好友-01】 userId:{}, friendId: {}", userId, friendId);

        // 添加好友
        if (friendId.equals(userId)) {
            throw new GlobalException("不允许添加自己为好友");
        }

        // 互相绑定好友关系
        FriendServiceImpl proxy = (FriendServiceImpl) AopContext.currentProxy();
        proxy.bindFriend(userId, friendId);
        proxy.bindFriend(friendId, userId);
        // 推送添加好友提示
        sendAddTipMessage(userId, friendId);
    }

    @Override
    public List<UserOnlineVO> findOnlineTerminals() {
        // 1. 查询好友id列表
        List<Long> friendIds = findFriendIds();

        // 2. 查询在线的好友终端
        Map<Long, List<IMTerminalType>> onlineMap = imClient.getOnlineTerminal(friendIds);

        // 3. 返回VO
        ArrayList<UserOnlineVO> vos = new ArrayList<>();
        onlineMap.forEach((userId, terminals) -> terminals.forEach(terminal -> {
            UserOnlineVO vo = new UserOnlineVO();
            vo.setUserId(userId);
            vo.setTerminal(terminal.code());
            vo.setOnline(true);
            vos.add(vo);
        }));
        return vos;
    }

    /**
     * ===================================
     */


    @Override
    public List<Long> findFriendIds() {
        // 查询好友id列表
        Long userId = SecurityUtils.getUserId();
        LambdaQueryWrapper<Friend> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(Friend::getUserId, userId);
        queryWrapper.eq(Friend::getDeleted, false);
        queryWrapper.select(Friend::getFriendId);
        List<Friend> friends = this.list(queryWrapper);
        return friends.stream().map(Friend::getFriendId).collect(Collectors.toList());
    }

    @Override
    public List<Friend> findByFriendIds(List<Long> friendIds) {
        // 查询用户的所有好友
        Long userId = SecurityUtils.getUserId();
        LambdaQueryWrapper<Friend> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(Friend::getUserId, userId);
        queryWrapper.in(Friend::getFriendId, friendIds);
        queryWrapper.eq(Friend::getDeleted, false);
        return friendMapper.selectList(queryWrapper);
    }

    @Override
    @CacheEvict(cacheNames = "im:cache:friend", key = "#userId+':'+#friendId")
    public void bindFriend(Long userId, Long friendId) {
        // 单向绑定好友关系
        LambdaQueryWrapper<Friend> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(Friend::getUserId, userId).eq(Friend::getFriendId, friendId);
        Friend friend = friendMapper.selectOne(queryWrapper);
        if (Objects.isNull(friend)) {
            friend = new Friend();
        }
        friend.setVersion(getNextVersion());
        friend.setUserId(userId);
        friend.setFriendId(friendId);
        User friendInfo = userMapper.selectById(friendId);
        friend.setFriendHeadImage(friendInfo.getHeadImageThumb());
        friend.setFriendNickName(friendInfo.getNickName());
        friend.setDeleted(false);
        this.saveOrUpdate(friend);
    }

    /**
     * 单向解除好友关系
     *
     * @param userId   用户id
     * @param friendId 好友的用户id
     */
    @CacheEvict(key = "#userId+':'+#friendId")
    public void unbindFriend(Long userId, Long friendId) {
        // 逻辑删除
        LambdaUpdateWrapper<Friend> wrapper = Wrappers.lambdaUpdate();
        wrapper.eq(Friend::getUserId, userId);
        wrapper.eq(Friend::getFriendId, friendId);
        wrapper.set(Friend::getDeleted, true);
        wrapper.set(Friend::getVersion, getNextVersion());
        this.update(wrapper);
        // 推送好友变化信息
        sendDelFriendMessage(userId, friendId);
    }

    /**
     * 查当前用户名下、未删除的好友记录
     */
//    private Friend getOwnedFriend(Long userId, Long friendId) {
//        return friendMapper.selectOne(new LambdaQueryWrapper<Friend>()
//                .eq(Friend::getUserId, userId)
//                .eq(Friend::getFriendId, friendId)
//                .eq(Friend::getDeleted, false));
//    }

//    List<Long> loadAllFriendIds(Long userId) {
//        LambdaQueryWrapper<Friend> wrapper = Wrappers.lambdaQuery();
//        wrapper.eq(Friend::getUserId, userId);
//        wrapper.eq(Friend::getDeleted, false);
//        wrapper.select(Friend::getFriendId);
//        List<Friend> friends = this.list(wrapper);
//        return friends.stream().map(Friend::getFriendId).collect(Collectors.toList());
//    }

    @Override
    public Long getNextVersion() {
        // 获取版本信息
        String key = StrUtil.join(":", RedisKey.IM_FRIEND_MAX_VERSION);
        if (redisTemplate.hasKey(key)) {
            return redisTemplate.opsForValue().increment(key);
        } else {
            LambdaQueryWrapper<Friend> queryWrapper = new LambdaQueryWrapper<>();
            queryWrapper.orderByDesc(Friend::getVersion);
            queryWrapper.last("limit 1");
            Friend friend = friendMapper.selectOne(queryWrapper);
            Long version = Objects.isNull(friend) ? 1 : friend.getVersion() + 1;
            redisTemplate.opsForValue().set(key, version);
            return version;
        }
    }

    @Transactional(rollbackFor = Exception.class)
    @Override
    public void delFriend(Long friendId) {
        Long userId = SecurityUtils.getUserId();
        // 互相解除好友关系
        FriendServiceImpl proxy = (FriendServiceImpl) AopContext.currentProxy();
        proxy.unbindFriend(userId, friendId);
        proxy.unbindFriend(friendId, userId);

        // 推送接触好友提示
        sendDelTipMessage(friendId);
        // 模拟对方向我推送在线状态
        IMTerminalType.codes().forEach(terminal -> sendOnlineStatus(friendId, userId, terminal));
        log.info("删除好友，用户id:{},好友id:{}", userId, friendId);
    }

    void sendAddTipMessage(Long userId, Long friendId) {

        log.info("【im-platform】【FriendService】【添加好友-02】添加好友成功，开始缓存打招呼消息");
        // 建立好友链接
        UserSession session = SecurityUtils.getSession(); // 注意：现在是接收方
        log.info("从缓存中获取用户信息, session: {}, {}", session.getUserId(), session.getUserName());
        PrivateMessage message = new PrivateMessage();
        message.setSendId(userId);
        message.setRecvId(friendId);
        message.setConvKey(ConvUtil.buildConvKey(message.getSendId(), message.getRecvId()));
        message.setContent("你们已成为好友，现在可以开始聊天了");
        message.setSendTime(new Date());
        message.setStatus(MessageStatus.PENDING.code());
        message.setType(MessageType.TIP_TEXT.code());
        privateMessageService.saveMessage(message);
        log.info("【im-platform】【FriendService】【添加好友-03】缓存消息成功，开始推送添加好友消息");

        PrivateMessageVO messageInfo = new PrivateMessageVO();
        BeanUtils.copyProperties(message, messageInfo);
        IMPrivateMessage<PrivateMessageVO> sendMessage = new IMPrivateMessage<>();
        sendMessage.setSender(new IMUserInfo(userId, session.getTerminal()));
        sendMessage.setRecvId(friendId);
        sendMessage.setSendToSelf(false);
        sendMessage.setData(messageInfo);

        // 推给对方
        imClient.sendPrivateMessage(sendMessage);
        // 推给自己
        messageInfo.setSendId(friendId);
        messageInfo.setRecvId(userId);
        sendMessage.setSender(new IMUserInfo(friendId, null));
        sendMessage.setRecvId(userId);
        sendMessage.setData(messageInfo);
        imClient.sendPrivateMessage(sendMessage);
    }

    private FriendVO convert(Friend f) {
        FriendVO vo = new FriendVO();
        vo.setId(f.getFriendId());
        vo.setHeadImage(f.getFriendHeadImage());
        vo.setNickName(f.getFriendNickName());
        vo.setDeleted(f.getDeleted());
        vo.setIsDnd(f.getIsDnd());
        vo.setIsTop(f.getIsTop());
        vo.setVersion(f.getVersion());
        return vo;
    }

    void sendDelFriendMessage(Long userId, Long friendId) {
        // 推送好友状态信息
        PrivateMessageVO msgInfo = new PrivateMessageVO();
        msgInfo.setSendId(friendId);
        msgInfo.setRecvId(userId);
        msgInfo.setSendTime(new Date());
        msgInfo.setType(MessageType.FRIEND_DEL.code());

        IMPrivateMessage<PrivateMessageVO> sendMessage = new IMPrivateMessage<>();
        sendMessage.setSender(new IMUserInfo(friendId, IMTerminalType.UNKNOW.code()));
        sendMessage.setRecvId(userId);
        sendMessage.setData(msgInfo);
        sendMessage.setSendToSelf(false);
        sendMessage.setSendResult(false);
        imClient.sendPrivateMessage(sendMessage);
    }

    void sendDelTipMessage(Long friendId) {
        UserSession session = SecurityUtils.getSession();
        // 推送好友状态信息
        PrivateMessage message = new PrivateMessage();
        message.setSendId(session.getUserId());
        message.setRecvId(friendId);
        message.setConvKey(ConvUtil.buildConvKey(message.getSendId(), message.getRecvId()));
        message.setSendTime(new Date());
        message.setType(MessageType.TIP_TEXT.code());
        message.setStatus(MessageStatus.PENDING.code());
        message.setContent("你们的好友关系已被解除");
        privateMessageService.saveMessage(message);
        // 推送
        PrivateMessageVO messageInfo = new PrivateMessageVO();
        BeanUtils.copyProperties(message, PrivateMessageVO.class);
        IMPrivateMessage<PrivateMessageVO> sendMessage = new IMPrivateMessage<>();
        sendMessage.setSender(new IMUserInfo(friendId, IMTerminalType.UNKNOW.code()));
        sendMessage.setRecvId(friendId);
        sendMessage.setData(messageInfo);
        imClient.sendPrivateMessage(sendMessage);
    }

    void sendSyncDndMessage(Long friendId, Boolean isDnd) {
        // 同步免打扰状态到其他终端
        UserSession session = SecurityUtils.getSession();
        PrivateMessageVO msgInfo = new PrivateMessageVO();
        msgInfo.setSendId(session.getUserId());
        msgInfo.setRecvId(friendId);
        msgInfo.setSendTime(new Date());
        msgInfo.setType(MessageType.FRIEND_DND.code());
        msgInfo.setContent(isDnd.toString());
        IMPrivateMessage<PrivateMessageVO> sendMessage = new IMPrivateMessage<>();
        sendMessage.setSender(new IMUserInfo(session.getUserId(), session.getTerminal()));
        sendMessage.setData(msgInfo);
        sendMessage.setSendToSelf(true);
        imClient.sendPrivateMessage(sendMessage);
    }

    void sendSyncTopMessage(Long friendId, Boolean isTop) {
        // 同步置顶状态到其他终端
        UserSession session = SecurityUtils.getSession();
        PrivateMessageVO msgInfo = new PrivateMessageVO();
        msgInfo.setSendId(session.getUserId());
        msgInfo.setRecvId(friendId);
        msgInfo.setSendTime(new Date());
        msgInfo.setType(MessageType.FRIEND_TOP.code());
        msgInfo.setContent(isTop.toString());
        IMPrivateMessage<PrivateMessageVO> sendMessage = new IMPrivateMessage<>();
        sendMessage.setSender(new IMUserInfo(session.getUserId(), session.getTerminal()));
        sendMessage.setData(msgInfo);
        sendMessage.setSendToSelf(true);
        imClient.sendPrivateMessage(sendMessage);
    }
}
