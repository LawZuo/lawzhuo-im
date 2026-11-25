package law.implatform.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import law.implatform.entity.GroupMessage;
import law.implatform.mapper.GroupMessageMapper;
import law.implatform.service.GroupMessageService;
import org.springframework.stereotype.Service;

@Service
public class GroupMessageServiceImpl extends ServiceImpl<GroupMessageMapper, GroupMessage> implements GroupMessageService {
}
