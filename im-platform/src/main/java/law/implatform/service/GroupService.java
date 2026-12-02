package law.implatform.service;

import law.implatform.entity.Group;
import law.implatform.model.dto.GroupInviteDTO;
import law.implatform.model.dto.GroupNewDTO;
import law.implatform.model.vo.GroupMemberVO;
import law.implatform.model.vo.GroupVO;

import java.util.List;

public interface GroupService {

    // 创建群聊
    GroupVO createGroup(GroupNewDTO groupNewDTO);

    // 修改群信息
    GroupVO updateGroup(GroupVO groupVO);

    // 修改群名
    void editGroupName(GroupVO groupVO);

    // 更新公告
    void editGroupNotice(GroupVO groupVO);

    // 解散群聊
    void deleteGroup(Long groupId);

    // 退出群聊
    void quitGroup(Long groupId);

    // 查询单个群聊信息
    GroupVO findGroupById(Long id);

    // 查找所有群聊
    List<GroupVO> findGroups(Long version);

    // 根据群聊ID查找群
    GroupVO findById(Long groupId);

    // 邀请好友进群
    void invite(GroupInviteDTO dto);

    // 检查群状态
    Group getAndCheckById(Long groupId);

    // 查询群成员
    List<GroupMemberVO> findGroupMembers(Long groupId, Long version);

}
