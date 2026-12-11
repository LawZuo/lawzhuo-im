package law.implatform.config;

import com.baomidou.mybatisplus.core.toolkit.StringUtils;
import law.implatform.config.props.StorageProperties;
import law.implatform.enums.StoragePlatformType;
import law.implatform.thirdparty.storage.FileStorageAPI;
import law.implatform.thirdparty.storage.MinioFileStorage;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 文件存储配置
 */
@Configuration
@RequiredArgsConstructor
public class FileStorageConfig {

    private final StorageProperties props;

    @Bean
    FileStorageAPI fileStorageAPI() {
        StoragePlatformType platformType = StoragePlatformType.fromCode(props.getPlatform());

        return switch (platformType) {
            case MINIO -> {
                if (StringUtils.isBlank(props.getEndpoint())) {
                    throw new IllegalStateException("storage.platform=minio 时请配置 endpoint");
                }
                yield new MinioFileStorage(props);
            }
            case ALIYUN -> null;
            case UNKNOWN -> null;
        };
    }
}
