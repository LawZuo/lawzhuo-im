package law.implatform.service;

import com.baomidou.mybatisplus.extension.service.IService;
import law.implatform.entity.GroupMember;

import java.util.Date;
import java.util.List;

public interface GroupMemberService extends IService<GroupMember> {

    /**
     * 批量添加成员
     *
     * @param groupId 群聊id
     * @param members 成员列表
     * @return 成功或失败
     */
    boolean saveOrUpdateBatch(Long groupId, List<GroupMember> members);

    /**
     * 获取群内成员最大版本号
     */
    Long getNextVersion();

    /**
     * 通过群组id和用户id查找群组用户
     */
    GroupMember findByGroupAndUserId(Long groupId, Long userId);

    /**
     * 通过群聊ID获取所有成员的ids
     */
    List<Long> findUserIdsByGroupId(Long groupId);

    /**
     * 根据用户id查询群聊成员
     *
     * @param userId 用户id
     * @return 成员列表
     */
    List<GroupMember> findByUserId(Long userId);

    /**
     * 根据用户id查询某段时间内退的群
     *
     * @param userId      用户id
     * @param minQuitTime 退群时间
     * @return 成员列表
     */
    public List<GroupMember> findQuitMembers(Long userId, Date minQuitTime);

    /**
     * 根据群里ID查询群聊成员
     */
    List<GroupMember> findByGroupId(Long groupId, Long version);

    /**
     * 通过群id移除群成员
     */
    void removeByGroupId(Long groupId);

    void removeByGroupAndUserId(Long groupId, Long userId);
}
