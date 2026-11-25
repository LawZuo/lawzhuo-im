package law.implatform.model.vo;

import lombok.Data;

/**
 * 群消息VO
 */

@Data
public class GroupVO {

    // 群id
    private Long id;

    // 群名称
    private String name;

    // 群主id
    private Long ownerId;

    // 头像
    private String headImage;

    // 头像缩略图
    private String headImageThumb;

    // 群公告
    private String notice;

    // 用户在群显示昵称
    private String remarkNickName;

    // 群内显示昵称
    private String showNickName;

    // 群名显示昵称
    private String showGroupName;

    // 群名备注
    private String remarkGroupName;

    // 是否已解散
    private Boolean dissolve;

    // 是否已退出
    private Boolean quit;

    // 账号是否被封禁
    private Boolean isBanned;

    // 被封禁理由
    private String reason;

    // 是否开启免打扰
    private Boolean isDnd;

    // 是否置顶会话
    private Boolean isTop;

    // 版本号
    private Long version;
}
