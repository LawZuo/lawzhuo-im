package law.implatform.service;

import com.baomidou.mybatisplus.extension.service.IService;
import law.implatform.entity.GroupMessage;

public interface GroupMessageService extends IService<GroupMessage> {

    // 保存群聊消息
    void saveMessage(GroupMessage message);
}
