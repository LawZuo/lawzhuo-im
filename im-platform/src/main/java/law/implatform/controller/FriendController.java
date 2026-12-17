package law.implatform.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import law.imcommon.util.R;
import law.implatform.annotation.RepeatSubmit;
import law.implatform.entity.FriendRequest;
import law.implatform.model.dto.FriendDndDTO;
import law.implatform.model.dto.FriendRequestAddBTO;
import law.implatform.model.dto.FriendRequestHandleBTO;
import law.implatform.model.dto.FriendTopDTO;
import law.implatform.model.vo.FriendVO;
import law.implatform.model.vo.UserOnlineVO;
import law.implatform.service.FriendRequestService;
import law.implatform.service.FriendService;
import law.implatform.util.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 好友
 */
@Slf4j
@RestController
@RequestMapping("/api/friend")
@RequiredArgsConstructor
public class FriendController {

    private final FriendService friendService;
    private final FriendRequestService friendRequestService;

    /**
     * 获取好友列表
     */
    @GetMapping("/list")
    public R<List<FriendVO>> findFriends(@RequestParam(defaultValue = "0") Long version) {
        return R.success(friendService.findFriends(version));
    }

    /**
     * 判断好友在线情况
     * 返回在线的好友终端集合
     */
    @GetMapping("/online")
    public R<List<UserOnlineVO>> findOnlineTerminals() {
        return R.success(friendService.findOnlineTerminals());
    }

    /**
     * 查找好友信息
     */
    @GetMapping("/find/{friendId}")
    public R<FriendVO> findFriend(@NotNull(message = "好友id不可为空") @PathVariable Long friendId) {
        return R.success(friendService.findFriend(friendId));
    }

    /**
     * 添加好友 - 发起好友请求
     */
    @RepeatSubmit
    @PostMapping("/request/add")
    public R addFriend(@Valid @RequestBody FriendRequestAddBTO dto) {
        friendRequestService.addFriendRequest(dto);
        return R.success();
    }

    /**
     * 处理好友申请
     */
    @RepeatSubmit
    @PostMapping("/request/handle")
    public R handleFriendRequest(@Valid @RequestBody FriendRequestHandleBTO dto) {
        friendRequestService.handleFriendRequest(dto);
        return R.success();
    }

    /**
     * 获取好友申请列表
     */
    @GetMapping("/request/list")
    public R<List<FriendRequest>> findRequestList() {
        List<FriendRequest> list = friendRequestService.findFriendRequestList();
        return R.success(list);
    }

    /**
     * 删除好友
     * 解除好友关系
     */
    @DeleteMapping("/delete/{friendId}")
    public R delFriend(@NotNull(message = "好友id不可为空") @PathVariable Long friendId) {
        friendService.delFriend(friendId);
        return R.success();
    }

    /**
     * 开启/关闭免打扰状态
     */
    @PutMapping("/dnd")
    public R setFriendDnd(@Valid @RequestBody FriendDndDTO dto) {
        friendService.setDnd(dto);
        return R.success();
    }

    /**
     * 开启/关闭会话置顶
     */
    @PutMapping("/top")
    public R setFriendTop(@Valid @RequestBody FriendTopDTO dto) {
        friendService.setTop(dto);
        return R.success();
    }
}
