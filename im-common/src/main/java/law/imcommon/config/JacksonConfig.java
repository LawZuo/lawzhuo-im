package law.imcommon.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;

/**
 * 全局 Long → String 序列化配置，解决雪花 ID 在前端 JS 中精度丢失的问题。
 *
 * <p>通过 {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}
 * 注册，im-platform / im-server 依赖 im-common 后自动生效。
 *
 * <p>两处使用：
 * <ul>
 *   <li>HTTP 响应：{@link #longToStringCustomizer()} 注入 Spring MVC 的 ObjectMapper；</li>
 *   <li>WebSocket 帧：{@link #createLongStringMapper()} 供 im-server 裸 ObjectMapper 的编码器复用。</li>
 * </ul>
 */
@AutoConfiguration
public class JacksonConfig {

    /**
     * HTTP 响应：把 Long（含基本类型 long）序列化为字符串。
     */
    @Bean
    public Jackson2ObjectMapperBuilderCustomizer longToStringCustomizer() {
        return builder -> builder.modules(longToStringModule());
    }

    /**
     * WebSocket 等不经过 Spring 容器的场景，复用同一份 Long → String 配置。
     */
    public static ObjectMapper createLongStringMapper() {
        return new ObjectMapper().registerModule(longToStringModule());
    }

    private static SimpleModule longToStringModule() {
        SimpleModule module = new SimpleModule();
        // 包装类型 Long
        module.addSerializer(Long.class, ToStringSerializer.instance);
        // 基本类型 long
        module.addSerializer(Long.TYPE, ToStringSerializer.instance);
        return module;
    }
}
