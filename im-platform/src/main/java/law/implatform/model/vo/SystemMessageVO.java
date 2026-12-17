package law.implatform.model.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import law.imcommon.serializer.DateToLongSerializer;
import lombok.Data;

import java.util.Date;

/**
 * 系统消息VO
 */
@Data
public class SystemMessageVO {
    /**
     * 消息id
     */
    private Long id;

    /**
     * 发送内容
     */
    private String content;

    /**
     * 消息内容类型 MessageType
     */
    private Integer type;

    /**
     * 发送时间
     */
    @JsonSerialize(using = DateToLongSerializer.class)
    private Date sendTime;
}
