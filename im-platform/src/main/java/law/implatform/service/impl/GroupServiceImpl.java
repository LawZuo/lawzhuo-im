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
import law.implatform.annotation.RedisLock;
import law.implatform.contant.Constant;
import law.implatform.contant.RedisKey;
import law.implatform.entity.Friend;
import law.implatform.entity.Group;
import law.implatform.entity.GroupMember;
import law.implatform.entity.GroupMessage;
import law.implatform.enums.MessageStatus;
import law.implatform.enums.MessageType;
import law.implatform.exception.GlobalException;
import law.implatform.mapper.GroupMapper;
import law.implatform.model.dto.GroupInviteDTO;
import law.implatform.model.dto.GroupNewDTO;
import law.implatform.model.vo.GroupMemberVO;
import law.implatform.model.vo.GroupMessageVO;
import law.implatform.model.vo.GroupVO;
import law.implatform.model.vo.UserVO;
import law.implatform.service.*;
import law.implatform.util.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.time.DateUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CacheConfig;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@CacheConfig(cacheNames = RedisKey.IM_CACHE_GROUP)
public class GroupServiceImpl extends ServiceImpl<GroupMapper, Group> implements GroupService {

    private final UserService userService;
    private final FriendService friendService;
    private final GroupMemberService groupMemberService;
    private final GroupMessageService groupMessageService;
    private final IMClient imClient;
    private final RedisTemplate<String, Object> redisTemplate;

    @Override
    public GroupVO findById(Long groupId) {
        UserSession session = SecurityUtils.getSession();
        Group group = super.getById(groupId);
        if (Objects.isNull(group)) {
            throw new GlobalException("群聊不存在");
        }
        GroupMember member = groupMemberService.findByGroupAndUserId(groupId, session.getUserId());
        if (Objects.isNull(member)) {
            throw new GlobalException("您未加入群聊");
        }
        return convert(group, member);
    }

    @RedisLock(prefixKey = RedisKey.IM_LOCK_GROUP_ENTER, key = "#dto.getGroupId()")
    @Transactional(rollbackFor = Exception.class)
    @Override
    public void invite(GroupInviteDTO dto) {
        // 1. 获取用户信息
        UserSession session = SecurityUtils.getSession();

        // 2. 判断群状态
        Group group = this.getAndCheckById(dto.getGroupId());

        // 3. 判断用户是否在群里
        GroupMember groupMember = groupMemberService.findByGroupAndUserId(dto.getGroupId(), session.getUserId());
        if (Objects.isNull(groupMember) || !groupMember.getQuit()) {
            throw new GlobalException("您不在群聊中,邀请失败");
        }

        // 4. 群聊人数校验
        List<GroupMember> groupMembers = groupMemberService.findByGroupId(dto.getGroupId(), 0L);
        long count = groupMembers.stream().filter(f -> !f.getQuit()).count();
        if (dto.getFriendIds().size() + count > Constant.MAX_GROUP_MEMBER) {
            throw new GlobalException("群聊人数不能大于" + Constant.MAX_GROUP_MEMBER + "人");
        }

        // 5. 获取好友信息
        List<Friend> friends = friendService.findByFriendIds(dto.getFriendIds());
        if (dto.getFriendIds().size() != friends.size()) {
            throw new GlobalException("部分用户不是您的好友，邀请失败");
        }

        // 6. 批量保存成员数据
        List<GroupMember> members = friends.stream().map(m -> {
            GroupMember member = groupMembers.stream()
                    .filter(f -> f.getUserId().equals(m.getFriendId()))
                    .findFirst()
                    .orElseGet(GroupMember::new);
            member.setGroupId(dto.getGroupId());
            member.setUserId(m.getFriendId());
            member.setUserNickName(m.getFriendNickName());
            member.setHeadImage(m.getFriendHeadImage());
            member.setCreatedTime(new Date());
            member.setQuit(false);
            return member;
        }).toList();
        if (!members.isEmpty()) {
            boolean batch = groupMemberService.saveOrUpdateBatch(group.getId(), members);
            if (!batch) {
                throw new GlobalException("邀请失败");
            }
        }

        // 7. 推送同步消息给被邀请人
        for (GroupMember m : members) {
            GroupVO groupVo = convert(group, m);
            sendAddGroupMessage(groupVo, List.of(m.getUserId()), false);
        }

        // 8. 推送进入群聊消息
        List<Long> userIds = groupMemberService.findUserIdsByGroupId(dto.getGroupId());
        String memberNames = members.stream().map(GroupMember::getShowNickName).collect(Collectors.joining(","));
        String content = String.format(" %s 邀请 %s 加入了群聊", session.getNickName(), memberNames);
        this.sendTipMessage(dto.getGroupId(), userIds, content);
        log.info("邀请进入群聊，群聊id:{},群聊名称:{},被邀请用户id:{}", group.getId(), group.getName(),
                dto.getFriendIds());
    }

    @Override
    public List<GroupMemberVO> findGroupMembers(Long groupId, Long version) {
        Group group = getById(groupId);
        List<GroupMember> members = groupMemberService.findByGroupId(groupId, version);
        return members.stream().map(m -> {
            GroupMemberVO vo = new GroupMemberVO();
            BeanUtils.copyProperties(m, vo);
            // 优先使用好友备注昵称
            vo.setShowGroupName(StrUtil.blankToDefault(m.getRemarkGroupName(), group.getName()));
            return vo;
        }).collect(Collectors.toList());
    }

    @Cacheable(key = "#groupId")
    @Override
    public Group getAndCheckById(Long groupId) {
        Group group = super.getById(groupId);
        if (Objects.isNull(group)) {
            throw new GlobalException("群组不存在");
        }
        if (group.getDissolve()) {
            throw new GlobalException("群组'" + group.getName() + "'已解散");
        }
        if (group.getIsBanned()) {
            throw new GlobalException("群组'" + group.getName() + "'已被封禁,原因:" + group.getReason());
        }
        return group;
    }

    @Override
    @Transactional(rollbackFor = Exception.class) // 事务
    public GroupVO createGroup(GroupNewDTO dto) {
        // 获取当前用户的id
        UserSession session = SecurityUtils.getSession();
        UserVO user = userService.findUserById(session.getUserId());

        // 排除自己
        List<Long> userIds = dto.getUserIds().stream().distinct()
                .filter(id -> !id.equals(user.getId())).toList();

        if (userIds.isEmpty()) {
            throw new GlobalException("请至少选择1位好友");
        }
        if (userIds.size() + 1 > Constant.MAX_GROUP_MEMBER) {
            throw new GlobalException("群聊人数不能大于" + Constant.MAX_GROUP_MEMBER + "人");
        }
        List<Friend> friends = friendService.findByFriendIds(userIds);

        if (userIds.size() != friends.size()) {
            throw new GlobalException("部分用户不是您的好友，邀请失败");
        }
        // 构建群成员对象
        Map<Long, Friend> friendMap = friends.stream().collect(Collectors.toMap(Friend::getFriendId, friend -> friend));
        log.info("map对象,{}", friendMap);
        // 创建群
        Group group = new Group();
        group.setName(buildGroupName(user.getNickName(), userIds, friendMap));
        group.setOwnerId(user.getId());
        this.save(group);
        // 添加群成员
        GroupMember ownerMember = new GroupMember();
        ownerMember.setGroupId(group.getId());
        ownerMember.setUserId(user.getId());
        ownerMember.setUserNickName(user.getNickName());
        ownerMember.setHeadImage(user.getHeadImageThumb());
        groupMemberService.save(ownerMember);

        List<GroupMember> invitedMembers = userIds.stream().map(id -> {
            Friend friend = friendMap.get(id);
            log.info("friendId: {}, friend: {}", id, friend);
            GroupMember groupMember = new GroupMember();
            groupMember.setGroupId(group.getId());
            groupMember.setUserId(friend.getFriendId());
            groupMember.setUserNickName(friend.getFriendNickName());
            groupMember.setHeadImage(friend.getFriendHeadImage());
            groupMember.setCreatedTime(new Date());
            groupMember.setQuit(false);
            return groupMember;
        }).toList();
        if (!invitedMembers.isEmpty()) {
            groupMemberService.saveOrUpdateBatch(group.getId(), invitedMembers);
        }
        // 获取当前创建的群聊信息
        GroupVO ownerVo = findById(group.getId());
        // 推送给自己其他终端
        sendAddGroupMessage(ownerVo, List.of(), true);

        // 推送给邀请的用户
        for (GroupMember invitedMember : invitedMembers) {
            GroupVO groupVo = convert(group, invitedMember);
            sendAddGroupMessage(groupVo, List.of(invitedMember.getUserId()), false);
        }

        // 推送创建群聊提示
        List<Long> allUserIds = groupMemberService.findUserIdsByGroupId(group.getId());
        List<String> memberNames = invitedMembers.stream().map(GroupMember::getShowNickName).toList();
        String content = String.format(" %s 邀请 %s 加入了群聊", session.getNickName(), memberNames);
        this.sendTipMessage(group.getId(), allUserIds, content);
        log.info("选择好友创建群聊，群聊id:{},群聊名称:{},成员用户id:{}", group.getId(), group.getName(), userIds);
        return ownerVo;

    }

    @CacheEvict(key = "#vo.getId()")
    @Transactional(rollbackFor = Exception.class)
    @Override
    public GroupVO updateGroup(GroupVO vo) {
        log.info("更新群聊");
        UserSession session = SecurityUtils.getSession();
        // 校验是不是群主，只有群主能改信息
        Group group = this.getAndCheckById(vo.getId());
        // 更新成员信息
        GroupMember member = groupMemberService.findByGroupAndUserId(vo.getId(), session.getUserId());
        if (Objects.isNull(member) || member.getQuit()) {
            throw new GlobalException("您不是群聊的成员");
        }
        member.setRemarkNickName(vo.getRemarkNickName());
        member.setRemarkGroupName(vo.getRemarkGroupName());
        member.setVersion(groupMemberService.getNextVersion());
        groupMemberService.updateById(member);
        // 群主有权修改群基本信息
        if (group.getOwnerId().equals(session.getUserId())) {
            // 群名、公告由各自的接口更新，个人设置提交不能覆盖它们。
            if (vo.getHeadImage() != null || vo.getHeadImageThumb() != null) {
                Group avatarUpdate = new Group();
                avatarUpdate.setId(group.getId());
                avatarUpdate.setHeadImage(vo.getHeadImage());
                avatarUpdate.setHeadImageThumb(vo.getHeadImageThumb());
                this.updateById(avatarUpdate);
                if (vo.getHeadImage() != null) group.setHeadImage(vo.getHeadImage());
                if (vo.getHeadImageThumb() != null) group.setHeadImageThumb(vo.getHeadImageThumb());
            }
        }
        log.info("修改群聊，群聊id:{},群聊名称:{}", group.getId(), group.getName());
        return convert(group, member);
    }

    @CacheEvict(key = "#vo.getId()")
    @Transactional(rollbackFor = Exception.class)
    @Override
    public void editGroupName(GroupVO vo) {
        if (vo.getId() == null) {
            throw new GlobalException("群ID不能为空");
        }
        if (StrUtil.isBlank(vo.getName()) || vo.getName().trim().length() > 64) {
            throw new GlobalException("群名称不能为空且不能超过64个字符");
        }
        String name = vo.getName().trim();
        log.info("更新群名");
        UserSession session = SecurityUtils.getSession();
        // 校验是不是群主，只有群主能改信息
        Group group = this.getAndCheckById(vo.getId());
        String oldName = group.getName();

        List<Long> memberIds = groupMemberService.findUserIdsByGroupId(vo.getId());
        if (!memberIds.contains(session.getUserId())) {
            throw new GlobalException("您不是群聊的成员");
        }

        if (!group.getOwnerId().equals(session.getUserId())) {
            throw new GlobalException("只有群主才能修改群名");
        }
        if (Objects.equals(oldName, name)) {
            return;
        }
        if (!this.update(Wrappers.<Group>lambdaUpdate().eq(Group::getId, group.getId()).set(Group::getName, name))) {
            throw new GlobalException("群名称更新失败");
        }
        log.info("修改群名，群聊id:{}, 修改前：{}, 修改后:{}", group.getId(), oldName, name);

        String content = String.format("%s 修改了群名：%s", session.getNickName(), name);
        this.sendTipMessage(vo.getId(), memberIds, content);
    }

    @CacheEvict(key = "#vo.getId()")
    @Transactional(rollbackFor = Exception.class)
    @Override
    public void editGroupNotice(GroupVO vo) {
        if (vo.getId() == null) {
            throw new GlobalException("群ID不能为空");
        }
        if (vo.getNotice() == null || vo.getNotice().length() > 1024) {
            throw new GlobalException("群公告必须提供且不能超过1024个字符");
        }
        log.info("更新公告");
        UserSession session = SecurityUtils.getSession();
        // 校验是不是群主，只有群主能改信息
        Group group = this.getAndCheckById(vo.getId());
        String oldNotice = group.getNotice();

        List<Long> memberIds = groupMemberService.findUserIdsByGroupId(vo.getId());
        if (!memberIds.contains(session.getUserId())) {
            throw new GlobalException("您不是群聊的成员");
        }

        if (!group.getOwnerId().equals(session.getUserId())) {
            throw new GlobalException("只有群主才能修改群公告");
        }
        if (Objects.equals(oldNotice, vo.getNotice())) {
            return;
        }
        if (!this.update(Wrappers.<Group>lambdaUpdate().eq(Group::getId, group.getId()).set(Group::getNotice, vo.getNotice()))) {
            throw new GlobalException("群公告更新失败");
        }
        log.info("修改群公告，群聊id:{}, 修改前：{}, 修改后:{}", group.getId(), oldNotice, vo.getNotice());

        String content = String.format("%s 更新了群公告：%s", session.getNickName(), vo.getNotice());
        this.sendTipMessage(vo.getId(), memberIds, content);
    }

    @Override
    @CacheEvict(key = "#groupId") // 删除缓存，在方法执行前删缓存
    @Transactional(rollbackFor = Exception.class)
    public void deleteGroup(Long groupId) {
        log.info("删除群聊，群聊ID: {}", groupId);

        UserSession session = SecurityUtils.getSession();
        Group group = this.getById(groupId);
        if (!group.getOwnerId().equals(session.getUserId())) {
            throw new GlobalException("只有群主才有权限解除群聊");
        }

        // 群聊用户id
        List<Long> userIds = groupMemberService.findUserIdsByGroupId(groupId);
        // 先发解散提示，再退群，保证离线可拉取到提示语
        String content = String.format("'%s'解散了群聊", session.getNickName());
        this.sendTipMessage(groupId, userIds, content);

        // 逻辑删除群数据
        group.setDissolve(true);
        this.updateById(group);
        // 删除成员数据
        groupMemberService.removeByGroupId(groupId);
        // 清理已读缓存
        String key = StrUtil.join(":", RedisKey.IM_GROUP_READED_POSITION, groupId);
        redisTemplate.delete(key);
        // 推送同步消息
        this.sendDelGroupMessage(groupId, userIds);
        log.info("删除群聊，群聊id:{},群聊名称:{}", group.getId(), group.getName());
    }

    @Override
    public void quitGroup(Long groupId) {
        Long userId = SecurityUtils.getSession().getUserId();
        Group group = this.getById(groupId);
        if (group.getOwnerId().equals(userId)) {
            throw new GlobalException("您是群主，不可退出群聊");
        }
        GroupMember member = groupMemberService.findByGroupAndUserId(groupId, userId);
        List<Long> userIds = groupMemberService.findUserIdsByGroupId(groupId);
        // 先发退出提示，再退群，保证离线可拉取到提示语
        String content = String.format("%s 退出了群聊", member.getShowNickName());
        this.sendTipMessage(groupId, userIds, content);
        groupMemberService.removeByGroupAndUserId(groupId, userId);
        // 推送同步消息
        this.sendDelGroupMessage(groupId, List.of(userId));
        log.info("退出群聊，群聊id:{},群聊名称:{},用户id:{}", group.getId(), group.getName(), userId);
    }

    @Override
    public GroupVO findGroupById(Long id) {
        UserSession session = SecurityUtils.getSession();
        Group group = super.getById(id);
        if (Objects.isNull(group)) {
            throw new GlobalException("群组不存在");
        }
        GroupMember member = groupMemberService.findByGroupAndUserId(id, session.getUserId());
        if (Objects.isNull(member)) {
            throw new GlobalException("您未加入群聊");
        }
        return convert(group, member);
    }

    @Override
    public List<GroupVO> findGroups(Long version) {
        UserSession session = SecurityUtils.getSession();
        List<GroupMember> groupMembers;

        if (version > 0) {
            // 增量拉取
            LambdaQueryWrapper<GroupMember> wrapper = Wrappers.lambdaQuery();
            wrapper.eq(GroupMember::getUserId, session.getUserId());
            wrapper.eq(GroupMember::getVersion, version);
            groupMembers = groupMemberService.list(wrapper);
        } else {
            // 全量拉取查询当前用户的群id列表
            groupMembers = groupMemberService.findByUserId(session.getUserId());
            // 60天内退的群可能存在退群前的离线消息,一并返回作为前端缓存
            Date minQuitTime = DateUtils.addDays(new Date(), Math.toIntExact(-Constant.MAX_OFFLINE_MESSAGE_DAYS));
            groupMembers.addAll(groupMemberService.findQuitMembers(session.getUserId(), minQuitTime));
        }

        if (groupMembers.isEmpty()) {
            return new ArrayList<>();
        }
        // 拉取群列表
        List<Long> ids = groupMembers.stream().map((GroupMember::getGroupId)).toList();
        LambdaQueryWrapper<Group> wrapper = Wrappers.lambdaQuery();
        wrapper.in(Group::getId, ids);
        List<Group> groups = this.list(wrapper);

        // 转vo
        Map<Long, GroupMember> map = groupMembers.stream().collect(Collectors.toMap(GroupMember::getGroupId, o -> o));
        return groups.stream().map(group -> convert(group, map.get(group.getId()))).collect(Collectors.toList());
    }

    // 构建群名
    private String buildGroupName(String ownerNickName, List<Long> userIds, Map<Long, Friend> friendMap) {
        ArrayList<String> names = new ArrayList<>();
        names.add(ownerNickName);
        for (Long userId : userIds) {
            Friend friend = friendMap.get(userId);
            if (!Objects.isNull(friend)) {
                names.add(friend.getFriendNickName());
            }
        }
        String groupName = String.join("、", names);
        if (groupName.length() > 32) {
            return groupName.substring(0, 31) + "…";
        }
        return groupName;
    }

    // 构建群聊响应对象
    private GroupVO convert(Group group, GroupMember member) {
        GroupVO vo = new GroupVO();
        BeanUtils.copyProperties(group, vo);

        if (!Objects.isNull(member)) {
            // 群成员还在群聊
            vo.setRemarkGroupName(member.getRemarkGroupName());
            vo.setRemarkNickName(member.getRemarkNickName());
            vo.setShowNickName(member.getShowNickName());
            vo.setShowGroupName(StrUtil.blankToDefault(member.getRemarkGroupName(), group.getName()));
            vo.setQuit(member.getQuit());
            vo.setIsDnd(member.getIsDnd());
            vo.setIsTop(member.getIsTop());
            vo.setVersion(member.getVersion());
        } else {
            // 群成员不在群聊
            vo.setShowGroupName(group.getName());
            vo.setQuit(true);
            vo.setIsDnd(false);
            vo.setIsTop(false);
            vo.setVersion(0L);
        }
        return vo;
    }

    // 发送加群消息
    private void sendAddGroupMessage(GroupVO group, List<Long> recvIds, Boolean sendToSelf) {
        UserSession session = SecurityUtils.getSession();
        // 构建群聊消息
        GroupMessageVO message = new GroupMessageVO();
        message.setContent(JSON.toJSONString(group));
        message.setType(MessageType.GROUP_NEW.code());
        message.setSendTime(new Date());
        message.setGroupId(group.getId());
        message.setSendId(session.getUserId());

        // 构建ws推送消息
        IMGroupMessage<GroupMessageVO> sendMessage = new IMGroupMessage<>();
        sendMessage.setSender(new IMUserInfo(session.getUserId(), session.getTerminal()));
        sendMessage.setRecvIds(recvIds);
        sendMessage.setSendToSelf(sendToSelf);
        sendMessage.setData(message);
        sendMessage.setSendResult(false);

        // 推送消息
        imClient.sendGroupMessage(sendMessage);

    }

    // 发送删除群消息
    private void sendDelGroupMessage(Long groupId, List<Long> recvIds) {
        UserSession session = SecurityUtils.getSession();
        GroupMessageVO msgInfo = new GroupMessageVO();
        msgInfo.setType(MessageType.GROUP_DEL.code());
        msgInfo.setSendTime(new Date());
        msgInfo.setGroupId(groupId);
        msgInfo.setSendId(session.getUserId());
        IMGroupMessage<GroupMessageVO> sendMessage = new IMGroupMessage<>();
        sendMessage.setSender(new IMUserInfo(session.getUserId(), session.getTerminal()));
        sendMessage.setRecvIds(recvIds);
        sendMessage.setData(msgInfo);
        sendMessage.setSendResult(false);
        sendMessage.setSendToSelf(false);
        imClient.sendGroupMessage(sendMessage);
    }

    // 发送提示消息
    private void sendTipMessage(Long groupId, List<Long> recvIds, String content) {
        UserSession session = SecurityUtils.getSession();
        // 消息入库
        GroupMessage groupMessage = new GroupMessage();
        groupMessage.setLocalId(IdWorker.getIdStr());
        groupMessage.setGroupId(groupId);
        groupMessage.setContent(content);
        groupMessage.setType(MessageType.TIP_TEXT.code());
        groupMessage.setStatus(MessageStatus.PENDING.code());
        groupMessage.setSendTime(new Date());
        groupMessage.setSendId(session.getUserId());
        groupMessageService.saveMessage(groupMessage);

        // 推送群聊消息
        GroupMessageVO msgInfo = new GroupMessageVO();
        BeanUtils.copyProperties(groupMessage, msgInfo);
        IMGroupMessage<GroupMessageVO> sendMessage = new IMGroupMessage<>();
        sendMessage.setSender(new IMUserInfo(session.getUserId(), session.getTerminal()));
        sendMessage.setRecvIds(recvIds);
        sendMessage.setData(msgInfo);
        sendMessage.setSendToSelf(false);
        sendMessage.setSendResult(false);
        imClient.sendGroupMessage(sendMessage);
    }


}
