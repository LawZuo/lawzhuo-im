package law.implatform.model.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import law.imcommon.serializer.DateToLongSerializer;
import lombok.Data;

import java.util.Date;

/**
 * 私聊消息VO。
 *
 * <p>属于 im-platform 业务层。该对象会被放进 IM 队列（{@code IMRecvInfo.data}），由 im-server
 * 原样下发给客户端。{@code IMRecvInfo.data} 已关闭 Jackson 默认类型信息（{@code @JsonTypeInfo(Id.NONE)}），
 * 队列里只传业务字段、不写 {@code @class}，im-server 反序列化为 {@code LinkedHashMap} 后透传，
 * 因此无需把本类下沉到 im-common，im-client / im-server 都不需要认识它。
 */
@Data
public class PrivateMessageVO {

    // 消息id
    private Long id;

    // 本地消息id
    private String localId;

    // 消息序列号，会话内连续递增
    private Long seqNo;

    // 发送者id
    private Long sendId;

    // 接收者id
    private Long recvId;

    // 发送内容
    private String content;

    // 消息内容类型 MessageType
    private Integer type;

    // 状态
    private Integer status;

    // 发送时间
    @JsonSerialize(using = DateToLongSerializer.class)
    private Date sendTime;

    // 是否删除
    private Boolean deleted;
}
