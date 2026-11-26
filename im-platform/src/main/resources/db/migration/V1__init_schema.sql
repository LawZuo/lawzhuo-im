# 用户表
CREATE TABLE IF NOT EXISTS `im_user`
(
    `id`               bigint        not null auto_increment primary key    comment 'id',
    `user_name`        varchar(255)  not null                               comment '用户名',
    `nick_name`        varchar(255)  not null                               comment '用户昵称',
    `head_image`       varchar(255)  default ''                             comment '用户头像',
    `head_image_thumb` varchar(255)  default ''                             comment '用户头像缩略图',
    `password`         varchar(255)  not null                               comment '密码',
    `sex`              tinyint       default 0                              comment '性别 0:男 1:女',
    `is_banned`        tinyint(1)    default 0                              comment '是否被封禁 0:否 1:是',
    `reason`           varchar(255)  default ''                             comment '被封禁原因',
    `type`             smallint      default 1                              comment '用户类型 1:普通用户 2:审核账户',
    `signature`        varchar(1024) default ''                             comment '个性签名',
    `last_login_time`  datetime      default null                           comment '最后登录时间',
    `created_time`     datetime      default current_timestamp              comment '创建时间',
    `is_deleted`       int           default 0                              comment '是否删除 0true 1false',
    unique key `idx_user_name` (user_name),
    key `idx_nick_name` (nick_name)
) ENGINE = innodb CHARSET = utf8mb4 COMMENT '用户';

# 好友表
CREATE TABLE IF NOT EXISTS `im_friend`
(
    `id`                bigint(20)   not null auto_increment    comment 'id',
    `user_id`           bigint(20)   not null                   comment '用户id',
    `friend_id`         bigint(20)   not null                   comment '好友id',
    `friend_nick_name`  varchar(255) not null                   comment '好友昵称',
    `friend_head_image` varchar(255) default ''                 comment '好友头像',
    `is_dnd`            tinyint(4)   default 0                  comment '免打扰标识(do not disturb) 0:关闭 1:开启',
    `is_top`            tinyint(1)   default 0                  comment '是否置顶会话',
    `deleted`           tinyint(4)   default 0                  comment '删除标识 0:正常 1:已删除',
    `created_time`      datetime     default current_timestamp  comment '创建时间',
    `version`           bigint(20)   default 0                  comment '版本号',
    primary key (`id`),
    unique key `idx_user_friend_id` (`user_id`, `friend_id`),
    key `idx_friend_id` (`friend_id`)
) ENGINE = innodb CHARSET = utf8mb4 COMMENT '好友';

# 好友申请
CREATE TABLE IF NOT EXISTS `im_friend_request`
(
    `id`           bigint           not null auto_increment                 comment 'id',
    `from_user_id` bigint           not null                                comment '申请人id',
    `to_user_id`   bigint           not null                                comment '被申请人id',
    `message`      varchar(1024)    default null                            comment '申请留言',
    `status`       tinyint          not null default 0                      comment '申请状态 0:待处理 1:通过 2:拒绝 3:撤回',
    `apply_time`   datetime(3)      not null default current_timestamp(3)   comment '申请时间',
    `handle_time`  datetime(3)      default null                            comment '处理时间',
    `version`      bigint           not null default 0                      comment '版本号',
    primary key (`id`),
    unique key `idx_from_to_user_id` (`from_user_id`, `to_user_id`),
    key `idx_to_user_status_apply_time` (`to_user_id`, `status`, `apply_time`)
) ENGINE = innodb CHARSET = utf8mb4 COMMENT '好友申请';

# 私聊消息
CREATE TABLE IF NOT EXISTS `im_private_message`
(
    `id`        bigint          not null auto_increment primary key comment 'id',
    `local_id`  varchar(64)                                         comment '业务id,由前端生成',
    `seq_no`    int             not null                            comment '序列号,单个会话消息的序号连续递增',
    `send_id`   bigint          not null                            comment '发送用户id',
    `recv_id`   bigint          not null                            comment '接收用户id',
    `conv_key`  varchar(64)     not null                            comment '会话key，格式:userId1_userId2',
    `content`   text character  set utf8mb4                         comment '发送内容',
    `type`      tinyint         not null                            comment '消息类型 0:文字 1:图片 2:文件 3:语音 4:视频 21:提示',
    `status`    tinyint         not null                            comment '状态 0:未读 1:已发送 2:撤回 3:已读',
    `send_time` datetime(3)     default current_timestamp(3)        comment '发送时间',
    key         `idx_conv_key_seq_no`(`conv_key`,`seq_no`),
    key         `idx_send_recv_id` (`send_id`, `recv_id`,`id`),
    key         `idx_recv_id` (`recv_id`)
) ENGINE = innodb CHARSET = utf8mb4 COMMENT '私聊消息';

# 群聊
CREATE TABLE IF NOT EXISTS `im_group`
(
    `id`               bigint       not null auto_increment   comment 'id',
    `name`             varchar(64)                            comment '群名称',
    `owner_id`         bigint       not null                  comment '群主ID',
    `head_image`       varchar(225)                           comment '群头像',
    `head_image_thumb` varchar(225)                           comment '群头像缩略图',
    `notice`           varchar(1024)                          comment '群公告',
    `is_banned`        tinyint(1)   default 0                 comment '是否被封禁',
    `reason`           varchar(225)                           comment '封禁原因',
    `dissolve`         tinyint(1)   default 0                 comment '是否已解散',
    `created_time`     datetime     default current_timestamp comment '创建时间',

    primary key (`id`),
    key `idx_owner_id` (`owner_id`)
) ENGINE = innodb CHARSET = utf8mb4 COMMENT '群聊';

# 群成员
CREATE TABLE IF NOT EXISTS `im_group_member`
(
    `id`                bigint       not null auto_increment    comment 'id',
    `group_id`          bigint       not null                   comment '群id',
    `user_id`           bigint       not null                   comment '用户id',
    `user_nick_name`    varchar(255) default ''                 comment '用户昵称',
    `remark_nick_name`  varchar(255) default ''                 comment '显示昵称备注',
    `head_image`        varchar(255) default ''                 comment '用户头像',
    `remark_group_name` varchar(255) default ''                 comment '显示群名备注',
    `is_dnd`            tinyint(1)   default 0                  comment '免打扰标识',
    `is_top`            tinyint(1)   default 0                  comment '是否置顶会话',
    `quit`              tinyint(1)   default 0                  comment '是否已退出',
    `quit_time`         datetime     default null               comment '退出时间',
    `created_time`      datetime     default current_timestamp  comment '创建时间',
    `version`           bigint       default 0                  comment '版本号',

    primary key (`id`),
    key                 `idx_group_id` (`group_id`),
    key                 `idx_user_id` (`user_id`)
) ENGINE = innodb CHARSET = utf8mb4 COMMENT '群成员';

# 群消息
CREATE TABLE IF NOT EXISTS `im_group_message`
(
    `id`             bigint         not null auto_increment         comment 'id',
    `local_id`       varchar(32)                                    comment '业务id,由前端生成',
    `group_id`       bigint         not null                        comment '群id',
    `seq_no`         int            not null                        comment '序列号,单个会话消息的序号连续递增',
    `send_id`        bigint         not null                        comment '发送用户id',
    `send_nick_name` varchar(255)   default ''                      comment '发送用户昵称',
    `content`        text           character set utf8mb4           comment '发送内容',
    `at_user_ids`    varchar(1024)                                  comment '被@的用户id列表，逗号分隔',
    `receipt`        tinyint(1)     default 0                       comment '是否回执消息',
    `receipt_ok`     tinyint(1)     default 0                       comment '回执消息是否完成',
    `type`           tinyint        not null                        comment '消息类型 0:文字 1:图片 2:文件 3:语音 4:视频 21:提示',
    `status`         tinyint        default 0                       comment '状态 0:未发出  2:撤回 ',
    `send_time`      datetime(3)    default current_timestamp(3)    comment '发送时间',

    primary key (`id`),
    key `idx_group_id_seq_no` (`group_id`,`seq_no`),
    key `idx_send_time` (`send_time`)
) ENGINE = innodb CHARSET = utf8mb4 COMMENT '群消息';