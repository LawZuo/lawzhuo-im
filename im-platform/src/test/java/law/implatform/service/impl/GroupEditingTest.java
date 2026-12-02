package law.implatform.service.impl;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import law.imclient.IMClient;
import law.implatform.entity.Group;
import law.implatform.entity.GroupMember;
import law.implatform.entity.GroupMessage;
import law.implatform.exception.GlobalException;
import law.implatform.model.vo.GroupVO;
import law.implatform.service.*;
import org.apache.ibatis.builder.MapperBuilderAssistant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class GroupEditingTest {
    private GroupServiceImpl service;
    private GroupMemberService members;
    private GroupMessageService messages;
    private IMClient client;
    private Group group;

    @BeforeAll
    static void initializeMapping() {
        TableInfoHelper.initTableInfo(new MapperBuilderAssistant(new MybatisConfiguration(), ""), Group.class);
    }

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        members = mock(GroupMemberService.class);
        messages = mock(GroupMessageService.class);
        client = mock(IMClient.class);
        service = spy(new GroupServiceImpl(mock(UserService.class), mock(FriendService.class), members,
                messages, client, mock(RedisTemplate.class)));
        group = new Group();
        group.setId(1L);
        group.setOwnerId(1001L);
        group.setName("原群名");
        group.setNotice("原公告");
        group.setHeadImage("avatar.png");
        doReturn(group).when(service).getAndCheckById(1L);
        doReturn(true).when(service).update(any(Wrapper.class));
        when(members.findUserIdsByGroupId(1L)).thenReturn(List.of(1001L, 2001L));
        loginAs(1001L);
    }

    @AfterEach
    void clearSession() {
        SecurityContextHolder.clearContext();
    }

    private void loginAs(Long userId) {
        Jwt jwt = Jwt.withTokenValue("test").header("alg", "none").subject(userId.toString())
                .claim("terminal", 0).claim("userName", "owner").claim("nickName", "群主昵称").build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }

    private GroupVO request() {
        GroupVO vo = new GroupVO();
        vo.setId(1L);
        return vo;
    }

    @Test
    @SuppressWarnings({"unchecked", "rawtypes"})
    void renameOnlyUpdatesNameAndSendsTip() {
        GroupVO vo = request();
        vo.setName(" 新群名 ");
        vo.setNotice("不能覆盖公告");
        service.editGroupName(vo);
        ArgumentCaptor<Wrapper> update = ArgumentCaptor.forClass(Wrapper.class);
        verify(service).update(update.capture());
        String sql = ((LambdaUpdateWrapper<Group>) update.getValue()).getSqlSet();
        assertTrue(sql.contains("name="));
        assertFalse(sql.contains("notice"));
        ArgumentCaptor<GroupMessage> tip = ArgumentCaptor.forClass(GroupMessage.class);
        verify(messages).saveMessage(tip.capture());
        assertEquals("群主昵称 修改了群名：新群名", tip.getValue().getContent());
    }

    @Test
    @SuppressWarnings({"unchecked", "rawtypes"})
    void noticeCanBeClearedWithoutChangingName() {
        GroupVO vo = request();
        vo.setNotice("");
        vo.setName("不能覆盖群名");
        service.editGroupNotice(vo);
        ArgumentCaptor<Wrapper> update = ArgumentCaptor.forClass(Wrapper.class);
        verify(service).update(update.capture());
        String sql = ((LambdaUpdateWrapper<Group>) update.getValue()).getSqlSet();
        assertTrue(sql.contains("notice="));
        assertFalse(sql.contains("name"));
        assertTrue(((LambdaUpdateWrapper<Group>) update.getValue()).getParamNameValuePairs().containsValue(""));
        verify(messages).saveMessage(any(GroupMessage.class));
    }

    @Test
    void ordinaryMembersCannotModifyOrPublishFakeTips() {
        loginAs(2001L);
        GroupVO vo = request();
        vo.setName("新群名");
        vo.setNotice("新公告");
        assertThrows(GlobalException.class, () -> service.editGroupName(vo));
        assertThrows(GlobalException.class, () -> service.editGroupNotice(vo));
        verifyNoInteractions(messages, client);
    }

    @Test
    void invalidFieldsAreRejectedWithoutNotifications() {
        GroupVO vo = request();
        vo.setName(" ");
        assertThrows(GlobalException.class, () -> service.editGroupName(vo));
        vo.setName("名".repeat(65));
        assertThrows(GlobalException.class, () -> service.editGroupName(vo));
        assertThrows(GlobalException.class, () -> service.editGroupNotice(vo));
        vo.setNotice("字".repeat(1025));
        assertThrows(GlobalException.class, () -> service.editGroupNotice(vo));
        vo.setId(null);
        assertThrows(GlobalException.class, () -> service.editGroupName(vo));
        assertThrows(GlobalException.class, () -> service.editGroupNotice(vo));
        verifyNoInteractions(messages, client);
    }

    @Test
    void unchangedValuesDoNotGenerateDuplicateTips() {
        GroupVO vo = request();
        vo.setName(group.getName());
        vo.setNotice(group.getNotice());
        service.editGroupName(vo);
        service.editGroupNotice(vo);
        verifyNoInteractions(messages, client);
    }

    @Test
    @SuppressWarnings("unchecked")
    void databaseUpdateFailureDoesNotPublishSuccess() {
        doReturn(false).when(service).update(any(Wrapper.class));
        GroupVO vo = request();
        vo.setName("新群名");
        vo.setNotice("新公告");
        assertThrows(GlobalException.class, () -> service.editGroupName(vo));
        assertThrows(GlobalException.class, () -> service.editGroupNotice(vo));
        verifyNoInteractions(messages, client);
    }

    @Test
    void personalSettingsPreserveGroupNameNoticeAndAvatar() {
        GroupMember member = new GroupMember();
        member.setQuit(false);
        when(members.findByGroupAndUserId(1L, 1001L)).thenReturn(member);
        GroupVO vo = request();
        vo.setName("旧接口不能改群名");
        vo.setNotice("旧接口不能改公告");
        vo.setRemarkNickName("我的昵称");
        vo.setRemarkGroupName("我的备注");
        GroupVO result = service.updateGroup(vo);
        assertEquals("原群名", result.getName());
        assertEquals("原公告", result.getNotice());
        assertEquals("avatar.png", result.getHeadImage());
        assertEquals("我的备注", result.getShowGroupName());
    }
}
