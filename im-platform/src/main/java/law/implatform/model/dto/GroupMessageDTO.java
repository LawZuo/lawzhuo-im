package law.implatform.model.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.hibernate.validator.constraints.Length;

import java.util.List;

/**
 * 群聊消息
 */
@Data
public class GroupMessageDTO {

    // 本地消息id,前端通过雪花算法生成
    @NotEmpty(message = "本地消息id不可为空")
    private String localId;

    // 群聊id
    @NotNull(message = "群聊id不可为空")
    private Long groupId;

    // 发送内容
    @Length(max = 1024, message = "发送内容长度不得大于1024")
    @NotEmpty(message = "发送内容不可为空")
    private String content;

    // 消息类型 0:文字 1:图片 2:文件 3:语音 4:视频
    @NotNull(message = "消息类型不可为空")
    private Integer type;

    // 是否回执消息
    private Boolean receipt = false;

    // 被@用户列表
    @Size(max = 20, message = "一次最多只能@20个小伙伴哦")
    private List<Long> atUserIds;



}
