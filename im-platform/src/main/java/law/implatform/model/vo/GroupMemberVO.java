package law.implatform.model.vo;

import lombok.Data;

@Data
public class GroupMemberVO {

    // 用户id
    private Long userId;

    // 群内显示名称
    private String showNickName;

    // 群内昵称备注
    private String remarkNickName;

    // 头像
    private String headImage;

    // 是否已退出
    private Boolean quit;

    // 是否在线
    private Boolean online;

    // 群名显示名称
    private String showGroupName;

    // 群名备注
    private String remarkGroupName;

    // 版本号
    private Long version;
}
