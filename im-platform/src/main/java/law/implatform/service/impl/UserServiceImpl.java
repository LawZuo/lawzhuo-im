package law.implatform.service.impl;

import cn.hutool.core.convert.Convert;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import law.imclient.IMClient;
import law.imcommon.enums.IMTerminalType;
import law.implatform.entity.User;
import law.implatform.exception.GlobalException;
import law.implatform.mapper.UserMapper;
import law.implatform.model.dto.ModifyPwdDTO;
import law.implatform.model.vo.OnlineTerminalVO;
import law.implatform.model.vo.UploadImageVO;
import law.implatform.model.vo.UserVO;
import law.implatform.service.FileService;
import law.implatform.service.UserService;
import law.implatform.util.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserServiceImpl extends ServiceImpl<UserMapper, User> implements UserService {

    private final UserMapper userMapper;
    private final IMClient imClient;
    private final FileService fileService;

    @Override
    public Long create(User user) {
        if (user == null) {
            throw new GlobalException("用户不能为空");
        }
        userMapper.insert(user);
        return user.getId();
    }

    @Override
    public void modifyPassword(ModifyPwdDTO dto) {
        log.info("修改密码");
    }

    @Override
    public User findUserByUserName(String username) {
        LambdaQueryWrapper<User> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.eq(User::getUserName, username);
        return userMapper.selectOne(queryWrapper);
    }

    @Override
    public void update(UserVO vo) {
        log.info("更新用户信息");
    }

    @Override
    public UserVO findUserById(Long id) {
        User user = userMapper.selectById(id);
        if (user == null) {
            return null;
        }

        UserVO vo = new UserVO();
        BeanUtils.copyProperties(user, vo);
        vo.setOnline(imClient.isOnline(id));
        return vo;
    }

    @Override
    public List<UserVO> search(String name) {
        log.info("根据用户昵称查询用户");
        return List.of();
    }

    @Override
    public List<OnlineTerminalVO> getOnlineTerminals(String userIds) {
        log.info("获取用户在线的终端类型,userIds: {}", userIds);
        Map<Long, List<IMTerminalType>> rns = imClient.getOnlineTerminal(Convert.toList(Long.class, userIds.split(",")));
        ArrayList<OnlineTerminalVO> vos = new ArrayList<>();
        for (Map.Entry<Long, List<IMTerminalType>> entry : rns.entrySet()) {
            Long key = entry.getKey();
            List<IMTerminalType> list = entry.getValue();
            vos.add(new OnlineTerminalVO(key, list));
        }

        return vos;
    }

    @Override
    public UploadImageVO uploadAvatar(MultipartFile file) {
        Long userId = SecurityUtils.getUserId();
        User existing = userMapper.selectById(userId);
        if (existing == null) {
            throw new GlobalException("用户不存在");
        }
        UploadImageVO vo = fileService.uploadImage(file, true, 50L);
        User update = new User();
        update.setId(userId);
        update.setHeadImage(vo.getOriginUrl());
        update.setHeadImageThumb(vo.getThumbUrl());
        userMapper.updateById(update);
        log.info("用户头像更新成功, userId:{}, url:{}", userId, vo.getOriginUrl());
        return vo;
    }
}
