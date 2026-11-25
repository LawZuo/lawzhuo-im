package law.implatform.service;

import com.baomidou.mybatisplus.extension.service.IService;
import law.implatform.entity.GroupMember;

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
}
