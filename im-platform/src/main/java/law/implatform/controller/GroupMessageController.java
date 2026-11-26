package law.implatform.controller;

import jakarta.validation.Valid;
import law.imcommon.util.R;
import law.implatform.model.dto.GroupMessageDTO;
import law.implatform.model.vo.GroupMessageVO;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 群聊消息控制层
 */

@RestController
@RequestMapping("/group/message")
@RequiredArgsConstructor
public class GroupMessageController {

    // 发送群聊消息
    @PostMapping("/send")
    public R<GroupMessageVO> sendMessage(@Valid @RequestBody GroupMessageDTO vo) {
        return R.success(new GroupMessageVO());
    }
}
