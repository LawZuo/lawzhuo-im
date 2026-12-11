package law.implatform.config.props;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 文件存储配置
 */
@Data
@Component
@ConfigurationProperties(prefix = "storage")
public class StorageProperties {

    /**
     * 存储厂商：minio | aliyun | tencent | huawei | qiniu
     */
    private String platform = "minio";

    private String accessKey;
    private String secretKey;
    private String endpoint;
    private String bucketName;
}
