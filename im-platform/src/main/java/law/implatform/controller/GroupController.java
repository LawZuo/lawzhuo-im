package law.implatform.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import law.imcommon.util.R;
import law.implatform.annotation.RepeatSubmit;
import law.implatform.model.dto.GroupInviteDTO;
import law.implatform.model.dto.GroupNewDTO;
import law.implatform.model.vo.GroupMemberVO;
import law.implatform.model.vo.GroupVO;
import law.implatform.service.GroupService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 群聊控制层
 */

@RestController
@RequestMapping("/group")
@RequiredArgsConstructor
public class GroupController {

    private final GroupService groupService;

    // 发起群聊
    @RepeatSubmit
    @PostMapping("/new")
    public R<GroupVO> newGroup(
            @Valid @RequestBody GroupNewDTO groupNewDTO
    ) {
        return R.success(groupService.createGroup(groupNewDTO));
    }

    // 邀请进群
    @RepeatSubmit
    @PostMapping("/invite")
    public R<Void> invite(@Valid @RequestBody GroupInviteDTO dto) {
        groupService.invite(dto);
        return R.success();
    }

    // 修改群聊信息
    @RepeatSubmit
    @PostMapping("/edit")
    public R<GroupVO> editGroup(
            @Valid @RequestBody GroupVO groupVO
    ) {
        return R.success(groupService.updateGroup(groupVO));
    }

    // 更换群名
    @RepeatSubmit
    @PostMapping("/edit/name")
    public R<Void> editGroupName(
            @Valid @RequestBody GroupVO groupVO
    ) {
        groupService.editGroupName(groupVO);
        return R.success();
    }

    // 更新群公告
    @RepeatSubmit
    @PostMapping("/edit/notice")
    public R<Void> editGroupNotice(
            @Valid @RequestBody GroupVO groupVO
    ) {
        groupService.editGroupNotice(groupVO);
        return R.success();
    }

    // 解散群聊
    @RepeatSubmit
    @DeleteMapping("/delete/{groupId}")
    public R<Void> deleteGroup(
            @NotNull(message = "群聊ID不能为空")
            @PathVariable Long groupId
    ) {
        groupService.deleteGroup(groupId);
        return R.success();
    }

    // 退出群聊
    @RepeatSubmit
    @DeleteMapping("/quit/{groupId}")
    public R<Void> quitGroup(@NotNull(message = "群聊id不能为空") @PathVariable Long groupId) {
        groupService.quitGroup(groupId);
        return R.success();
    }

    // 查询单个群聊
    @GetMapping("/find/{groupId}")
    public R<GroupVO> findGroup(
            @NotNull(message = "群聊ID不能为空")
            @PathVariable Long groupId
    ) {
        return R.success(groupService.findGroupById(groupId));
    }

    // 查询群聊列表
    @GetMapping("/list")
    public R<List<GroupVO>> findGroups(@RequestParam(defaultValue = "0") Long version) {
        return R.success(groupService.findGroups(version));
    }

    /**
     * 查询群聊成员
     */
    @GetMapping("/members/{groupId}")
    public R<List<GroupMemberVO>> findGroupMembers(@NotNull(message = "群聊id不能为空") @PathVariable Long groupId,
                                                        @RequestParam(defaultValue = "0") Long version) {
        return R.success(groupService.findGroupMembers(groupId, version));
    }
}
