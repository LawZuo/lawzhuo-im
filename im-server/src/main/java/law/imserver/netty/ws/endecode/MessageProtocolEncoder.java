package law.imserver.netty.ws.endecode;

import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.MessageToMessageEncoder;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import law.imcommon.config.JacksonConfig;
import law.imcommon.model.IMSendInfo;

import java.util.List;

public class MessageProtocolEncoder extends MessageToMessageEncoder<IMSendInfo> {
    // Long → String，避免雪花 ID 在前端 JS 中精度丢失；静态复用，避免每帧 new
    private static final com.fasterxml.jackson.databind.ObjectMapper OBJECT_MAPPER =
            JacksonConfig.createLongStringMapper();

    @Override
    protected void encode(
            ChannelHandlerContext ctx,
            IMSendInfo msg,
            List<Object> out
    ) throws Exception {
        String text = OBJECT_MAPPER.writeValueAsString(msg);
        // 必须放 TextWebSocketFrame；放 String 时下游帧编码器无法处理，写入会静默失败
        out.add(new TextWebSocketFrame(text));
    }
}
