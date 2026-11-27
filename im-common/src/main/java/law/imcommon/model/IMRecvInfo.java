package law.imcommon.model;

import com.fasterxml.jackson.annotation.JsonTypeInfo;
import lombok.Data;

import java.util.List;

@Data
public class IMRecvInfo {
    // 命令类型 IMCmdType
    private Integer cmd;

    // 发送方
    private IMUserInfo sender;

    // 接收方用户列表
    List<IMUserInfo> receivers;

    // 是否需要回调发送结果
    private Boolean sendResult;

    // 当前服务名（回调发送结果使用）
    private String serviceName;

    /**
     * 推送消息体。
     *
     * <p>关闭 Jackson 默认类型信息写入：data 由业务层（如 im-platform）提供，im-server 只做透传下发，
     * 不依赖、也不需要认识具体的业务类型。若写入 {@code @class}，im-server 的
     * {@code GenericJackson2JsonRedisSerializer} 会因 classpath 里没有该业务类而抛
     * {@code SerializationException}。关闭后 im-server 侧反序列化为 {@code LinkedHashMap}，原样下发即可。
     */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NONE)
    private Object data;
}
