package law.implatform.thirdparty.storage;

import cn.hutool.core.lang.UUID;
import cn.hutool.core.util.StrUtil;
import io.minio.BucketExistsArgs;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.http.Method;
import law.implatform.config.props.StorageProperties;
import law.implatform.exception.GlobalException;
import lombok.SneakyThrows;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.util.concurrent.TimeUnit;


@Slf4j
public class MinioFileStorage extends AbstractFileStorageAPI {

    private final MinioClient minioClient;

    public MinioFileStorage(StorageProperties props) {
        super(props);
        this.minioClient = MinioClient.builder()
                .endpoint(props.getEndpoint())
                .credentials(props.getAccessKey(), props.getSecretKey())
                .build();
    }

    @SneakyThrows
    @Override
    public void ensureBucket() {
        // 检查桶是否存在
        boolean exists = minioClient.bucketExists(BucketExistsArgs.builder().bucket(props.getBucketName()).build());

        if (!exists) {
            // 桶不存在
            log.warn("Bucket {} does not exist", props.getBucketName());
            throw new GlobalException("Bucket does not exist");

        }
        log.info("Bucket {} exists", props.getBucketName());
    }

    @Override
    @SneakyThrows
    public String upload(MultipartFile file) {
        // 检查桶是否存在
        boolean exists = minioClient.bucketExists(BucketExistsArgs.builder().bucket(props.getBucketName()).build());

        if (!exists) {
            // 桶不存在
            log.warn("Bucket {} does not exist", props.getBucketName());
            throw new GlobalException("Bucket does not exist");

        }
        String originalFilename = file.getOriginalFilename();
        assert originalFilename != null;
        String suffix = originalFilename.substring(originalFilename.lastIndexOf('.'));
        String objectName = UUID.randomUUID() + suffix;

        try  (InputStream inputStream = file.getInputStream()) {
            minioClient.putObject(
                    PutObjectArgs.builder()
                            .bucket(props.getBucketName())
                            .object(objectName)
                            .stream(inputStream, file.getSize(), -1)
                            .contentType(file.getContentType())
                            .build()
            );
        }
        return getPreviewUrl(objectName);
    }

    // 获取临时预览链接
    private String getPreviewUrl(String objectName) throws Exception {
        String presignedObjectUrl = minioClient.getPresignedObjectUrl(
                GetPresignedObjectUrlArgs.builder()
                        .method(Method.GET)
                        .bucket(props.getBucketName())
                        .object(objectName)
                        .expiry(30, TimeUnit.MINUTES)
                        .build()
        );
        log.info("presignedObjectUrl : {}", presignedObjectUrl);
        return StrUtil.isEmpty(presignedObjectUrl) ? objectName : presignedObjectUrl;
    }
}
