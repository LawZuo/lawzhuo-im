package law.implatform.controller;

import jakarta.validation.Valid;
import law.imcommon.util.R;
import law.implatform.model.dto.GroupMessageDTO;
import law.implatform.model.dto.GroupMessageHistoryDTO;
import law.implatform.model.vo.GroupMessageVO;
import law.implatform.service.GroupMessageService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 群聊消息控制层
 */

@RestController
@RequestMapping("/group/message")
@RequiredArgsConstructor
public class GroupMessageController {

    private final GroupMessageService groupMessageService;

    // 发送群聊消息
    @PostMapping("/send")
    public R<GroupMessageVO> sendMessage(@Valid @RequestBody GroupMessageDTO dto) {
        return R.success(groupMessageService.sendMessage(dto));
    }

    // 拉取离线消息
    @GetMapping(value = "/loadOfflineMessage")
    public R<List<GroupMessageVO>> loadOfflineMessage(@RequestParam Long minId) {
        return R.success(groupMessageService.loadOffineMessage(minId));
    }

    // 消息已读 将群聊中的消息状态置为已读
    @PutMapping("/readed")
    public R readedMessage(@RequestParam Long groupId,@RequestParam(required = false) Long messageId) {
        groupMessageService.readedMessage(groupId,messageId);
        return R.success();
    }

    // 获取已读用户id 获取消息已读用户列表
    @GetMapping("/findReadedUsers")
    public R<List<Long>> findReadedUsers(@RequestParam Long groupId,
                                              @RequestParam Long messageId) {
        return R.success(groupMessageService.findReadedUsers(groupId, messageId));
    }

    // 查询历史消息
    @PostMapping("/history")
    public R loadHistoryMessage(@Valid @RequestBody GroupMessageHistoryDTO dto) {
        return R.success(groupMessageService.loadHistoryMessage(dto));
    }
}
