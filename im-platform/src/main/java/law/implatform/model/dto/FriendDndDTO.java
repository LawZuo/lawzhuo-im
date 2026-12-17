package law.implatform.model.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

/**
 * 好友免打扰
 */
@Data
public class FriendDndDTO {

    /**
     * 好友用户id
     */
    @NotNull(message = "好友id不可为空")
    private Long friendId;

    /**
     * 消息免打扰状态
     */
    @NotNull(message = "消息免打扰状态不可为空")
    private Boolean isDnd;
}
