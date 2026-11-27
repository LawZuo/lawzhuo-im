package law.implatform.model.vo;

import law.implatform.enums.SystemType;
import lombok.Data;

/**
 * 好友申请系统消息体。
 */
@Data
public class FriendRequestVO {

    /** 事件标识 - 用于识别ws系统事件 SystemType  */
    private Integer code = SystemType.FRIEND_REQUEST.code();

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
