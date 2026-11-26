package law.imcommon.model;

import lombok.Data;

/**
 * 好友申请系统消息体。
 *
 * <p>放在 im-common 而不是 im-platform：该对象会作为 {@link IMSystemMessage#getData()}
 * 写入 Redis 队列，由 im-server 反序列化后原样下发。若使用 im-platform 的实体，
 * im-server 的 GenericJackson2JsonRedisSerializer 会因为找不到 {@code @class} 对应的类型而抛
 * {@code SerializationException}，导致系统消息被队列消费者丢弃。
 */
@Data
public class FriendRequestMessage {

    /** 申请记录 id */
    private String id;

    /** 申请人用户 id */
    private String fromUserId;

    /** 被申请人用户 id */
    private String toUserId;

    /** 申请留言 */
    private String message;

    /** 申请状态：0 待处理 */
    private Integer status;

    /** 申请时间（毫秒时间戳） */
    private Long applyTime;

    /** 处理时间（毫秒时间戳） */
    private Long handleTime;

    /** 版本号 */
    private Long version;
}
