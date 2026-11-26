package law.imserver.netty.processor;

import law.imcommon.enums.IMCmdType;
import law.imserver.netty.processor.factory.*;
import law.imserver.util.SpringContextHolder;

/**
 * 处理器工厂
 */

public class ProcessorFactory {

    public static AbstractMessageProcessor createProcessor(IMCmdType cmd) {

        return switch (cmd) {
            case LOGIN -> SpringContextHolder.getApplicationContext().getBean(LoginMessageProcessor.class);
            case HEART_BEAT -> SpringContextHolder.getApplicationContext().getBean(HeartbeatProcessor.class);
            case PRIVATE_MESSAGE -> SpringContextHolder.getApplicationContext().getBean(PrivateMessageProcessor.class);
            case GROUP_MESSAGE ->  SpringContextHolder.getApplicationContext().getBean(GroupMessageProcessor.class);
            case FORCE_LOGOUT -> SpringContextHolder.getApplicationContext().getBean(ForceLogoutProcessor.class);
            case SYSTEM_MESSAGE -> SpringContextHolder.getApplicationContext().getBean(SystemMessageProcessor.class);
            default -> null;
        };
    }
}
