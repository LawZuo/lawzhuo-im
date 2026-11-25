package law.implatform.model.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

/**
 * 选择好友创建群聊
 */
@Data
public class GroupNewDTO {

    /**
     * 好友用户id列表
     */
    @Size(min = 1, max = 100, message = "一次最多选择50位好友")
    @NotEmpty(message = "请选择好友")
    private List<Long> userIds;
}
