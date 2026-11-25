package law.implatform.model.vo;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import law.imcommon.serializer.DateToLongSerializer;
import lombok.Data;

import java.util.Date;
import java.util.List;

@Data
public class GroupMessageVO {

    // 消息id
    private Long id;

    // 本地消息id
    private String localId;

    // 消息序列号，会话内连续递增
    private Long seqNo;

    // 群聊id
    private Long groupId;

    // 发送者id
    private Long sendId;

    // 发送者昵称
    private String sendNickName;

    // 消息内容
    private String content;

    // 消息内容类型 具体枚举值由应用层定义
    private Integer type;

    // 是否回执消息
    private Boolean receipt;

    // 回执消息是否完成
    private Boolean receiptOk;

    // 已读消息数量
    private Integer readedCount = 0;

    // 用户列表
    private List<Long> atUserIds;

    // 状态
    private Integer status;

    // 发送时间
    @JsonSerialize(using = DateToLongSerializer.class)
    private Date sendTime;

    // 是否删除
    private Boolean deleted;
}
