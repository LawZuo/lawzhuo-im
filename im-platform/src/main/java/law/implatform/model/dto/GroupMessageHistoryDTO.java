package law.implatform.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

/**
 * 查询群聊历史消息DTO
 */
@Data
public class GroupMessageHistoryDTO {

    // 群id
    @NotNull(message = "群id不可为空")
    Long groupId;

    // 条件1:本地消息列表
    @Size(max = 100, message = "一次最多拉取100条消息")
    List<String> localIds;

    // 条件2:消息序号列表
    @Size(max = 100, message = "一次最多拉取100条消息")
    List<Long> seqNos;

    // 条件3:最小消息序号
    Long minSeqNo;

    // 条件3:最大消息序号,0或负值表示不限制
    Long maxSeqNo;
}
