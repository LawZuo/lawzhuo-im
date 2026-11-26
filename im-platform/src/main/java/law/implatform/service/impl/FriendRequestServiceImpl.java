package law.implatform.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import law.imclient.IMClient;
import law.imcommon.model.FriendRequestMessage;
import law.imcommon.model.IMPrivateMessage;
import law.imcommon.model.IMSystemMessage;
import law.imcommon.model.IMUserInfo;
import law.imcommon.model.UserSession;
import law.imcommon.model.vo.PrivateMessageVO;
import law.implatform.entity.FriendRequest;
import law.implatform.entity.PrivateMessage;
import law.implatform.enums.FriendRequestStatus;
import law.implatform.enums.MessageStatus;
import law.implatform.enums.MessageType;
import law.implatform.exception.GlobalException;
import law.implatform.mapper.FriendRequestMapper;
import law.implatform.model.dto.FriendRequestAddBTO;
import law.implatform.model.dto.FriendRequestHandleBTO;
import law.implatform.service.FriendRequestService;
import law.implatform.service.FriendService;
import law.implatform.service.PrivateMessageService;
import law.implatform.util.ConvUtil;
import law.implatform.util.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class FriendRequestServiceImpl extends ServiceImpl<FriendRequestMapper, FriendRequest> implements FriendRequestService {

    private final FriendService friendService;
    private final PrivateMessageService privateMessageService;
    private final IMClient imClient;

    @Override
    public List<FriendRequest> findFriendRequestList() {
        UserSession session = SecurityUtils.getSession();
        Long userId = session.getUserId(); // 用户id
        LambdaQueryWrapper<FriendRequest> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(FriendRequest::getFromUserId, userId);
        return this.list(queryWrapper);
    }

    @Override
    public void handleFriendRequest(FriendRequestHandleBTO dto) {
        UserSession session = SecurityUtils.getSession();
        Long toUserId = session.getUserId(); // 用户id

        if (dto.getStatus() == 1) {
            // 通过
            log.info("用户同意好友申请，formUserId:{}, toUserId:{}", dto.getFromUserId(), toUserId);
            friendService.addFriend(dto.getFromUserId(), toUserId);
        } else if (dto.getStatus() == 2) {
            // 拒绝 不进行任何操作
            log.info("用户取消好友申请，formUserId:{}, toUserId:{}", dto.getFromUserId(), toUserId);
        }

        // 删除请求
        LambdaQueryWrapper<FriendRequest> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(FriendRequest::getFromUserId, dto.getFromUserId());
        queryWrapper.eq(FriendRequest::getToUserId, toUserId);
        boolean flag = this.remove(queryWrapper);
        log.info("删除好友请求是否成功:{}", flag);
    }


    @Override
    @Transactional(rollbackFor = Exception.class)
    public void addFriendRequest(FriendRequestAddBTO dto) {
        UserSession session = SecurityUtils.getSession();
        Long fromUserId = session.getUserId(); // 发起用户id
        Long toUserId = dto.getToUserId(); // 接收用户id
        log.info("【im-platform】【FriendService】【添加好友-01】 toUserId:{}, fromUserId: {}", toUserId, fromUserId);

        // 添加好友
        if (toUserId.equals(fromUserId)) {
            throw new GlobalException("不允许添加自己为好友");
        }

        // 查看重复申请,存在申请不做处理
        LambdaQueryWrapper<FriendRequest> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(FriendRequest::getFromUserId, fromUserId);
        queryWrapper.eq(FriendRequest::getToUserId, toUserId);
        FriendRequest friendRequest = this.getOne(queryWrapper);
        if (friendRequest != null) return;

        // 判断是否已经是好友
        Boolean isFriend = friendService.isFriend(fromUserId, toUserId);
        if (isFriend) {
            throw new GlobalException("好友已存在");
        }

        // 发起好友请求
        FriendRequest vo = new FriendRequest();
        vo.setFromUserId(fromUserId);
        vo.setToUserId(toUserId);
        vo.setMessage(dto.getMessage());
        vo.setStatus(FriendRequestStatus.WAIT.code());
        vo.setApplyTime(new Date());
        this.save(vo);

        // 发送系统消息
        sendRequestMessage(vo);
    }

    // 发起消息通知
    void sendRequestMessage(FriendRequest requestMessage) {
        // 使用 im-common 中的消息体：im-server 只依赖 im-common，
        // 若直接传 im-platform 的 FriendRequest 实体，队列反序列化会因找不到 @class 而失败。
        FriendRequestMessage payload = new FriendRequestMessage();
        payload.setId(String.valueOf(requestMessage.getId()));
        payload.setFromUserId(String.valueOf(requestMessage.getFromUserId()));
        payload.setToUserId(String.valueOf(requestMessage.getToUserId()));
        payload.setMessage(requestMessage.getMessage());
        payload.setStatus(requestMessage.getStatus());
        payload.setApplyTime(requestMessage.getApplyTime() == null ? null : requestMessage.getApplyTime().getTime());
        payload.setHandleTime(requestMessage.getHandleTime() == null ? null : requestMessage.getHandleTime().getTime());
        payload.setVersion(requestMessage.getVersion());

        IMSystemMessage<FriendRequestMessage> systemMessage = new IMSystemMessage<>();
        LinkedList<Long> recvIds = new LinkedList<>();
        recvIds.add(requestMessage.getToUserId());
        systemMessage.setRecvIds(recvIds);
        systemMessage.setData(payload);
        imClient.sendSystemMessage(systemMessage);
    }
}
