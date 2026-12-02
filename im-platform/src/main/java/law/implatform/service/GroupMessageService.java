package law.implatform.service;

import com.baomidou.mybatisplus.extension.service.IService;
import law.implatform.entity.GroupMessage;
import law.implatform.model.dto.GroupMessageDTO;
import law.implatform.model.dto.GroupMessageHistoryDTO;
import law.implatform.model.vo.GroupMessageVO;

import java.util.List;

public interface GroupMessageService extends IService<GroupMessage> {

    // 保存群聊消息
    void saveMessage(GroupMessage message);

    // 发送群聊消息
    GroupMessageVO sendMessage(GroupMessageDTO dto);

    // 拉取离线消息 消息起始id
    List<GroupMessageVO> loadOffineMessage(Long minId);

    // 消息已读,同步其他终端，清空未读数量
    void readedMessage(Long groupId, Long messageId);

    // 查询群里消息已读用户id列表
    List<Long> findReadedUsers(Long groupId, Long messageId);

    // 拉取历史消息
    List<GroupMessageVO> loadHistoryMessage(GroupMessageHistoryDTO dto);
}
