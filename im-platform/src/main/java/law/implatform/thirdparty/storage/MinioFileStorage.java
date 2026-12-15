package law.implatform.thirdparty.storage;

import cn.hutool.core.util.StrUtil;
import io.minio.*;
import io.minio.http.Method;
import law.implatform.config.props.StorageProperties;
import lombok.SneakyThrows;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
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
        String bucketName = props.getBucketName();

        try {
            boolean exists = minioClient.bucketExists(BucketExistsArgs.builder().bucket(bucketName).build());
            if (!exists) {
                // 不存在，创建桶
                minioClient.makeBucket(MakeBucketArgs.builder().bucket(bucketName).build());
                setBucketPublic(bucketName);
            }
        } catch (Exception e) {
            log.error("初始化 MinIO bucket 失败, bucket:{}", bucketName, e);
        }
        log.info("Bucket {} exists", props.getBucketName());
    }


    @Override
    @SneakyThrows
    public String upload(String path, MultipartFile file) {

        String originalFilename = file.getOriginalFilename();
        if (StringUtils.isEmpty(originalFilename)) {
            throw new RuntimeException("文件名为空");
        }
        String objectName = buildObjectName(originalFilename);

        try (InputStream stream = file.getInputStream()) {
            PutObjectArgs objectArgs = PutObjectArgs.builder()
                    .bucket(props.getBucketName())
                    .object(fullObjectKey(path, objectName))
                    .stream(stream, file.getSize(), -1)
                    .contentType(resolveContentType(originalFilename, file.getContentType()))
                    .build();
            minioClient.putObject(objectArgs);
            return objectName;
        }
    }

    @Override
    public String upload(String path, String name, byte[] data, String contentType) {
        String objectName = buildObjectName(name);
        try (InputStream stream = new ByteArrayInputStream(data)) {
            PutObjectArgs objectArgs = PutObjectArgs.builder()
                    .bucket(props.getBucketName())
                    .object(fullObjectKey(path, objectName))
                    .stream(stream, data.length, -1)
                    .contentType(resolveContentType(name, contentType))
                    .build();
            minioClient.putObject(objectArgs);
            return objectName;
        } catch (Exception e) {
            log.error("MinIO 上传文件失败", e);
            return null;
        }
    }

    @Override
    public boolean remove(String objectKey) {
        try {
            minioClient.removeObject(
                    RemoveObjectArgs.builder().bucket(props.getBucketName()).object(objectKey).build());
            return true;
        } catch (Exception e) {
            log.warn("MinIO 删除文件失败, objectKey:{}", objectKey, e);
            return false;
        }
    }

    @Override
    public boolean isExist(String objectKey) {
        try {
            minioClient.statObject(
                    StatObjectArgs.builder().bucket(props.getBucketName()).object(objectKey).build());
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public byte[] getObject(String objectKey) {
        try (InputStream stream = minioClient.getObject(
                GetObjectArgs.builder().bucket(props.getBucketName()).object(objectKey).build())) {
            return stream.readAllBytes();
        } catch (Exception e) {
            log.warn("MinIO 下载文件失败, objectKey:{}", objectKey, e);
            return null;
        }
    }

    @Override
    public String resolveObjectKey(String fileUrl) {
        String marker = "/" + props.getBucketName() + "/";
        int idx = fileUrl.indexOf(marker);
        if (idx < 0) {
            return null;
        }
        return fileUrl.substring(idx + marker.length());
    }

    @Override
    public String getFileUrl(String path, String objectName) {
        return buildPathStyleUrl(path, objectName);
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

    // 设置桶公开访问策略
    private void setBucketPublic(String bucketName) {
        try {
            String sb = "{" +
                    "\"Version\":\"2012-10-17\"," +
                    "\"Statement\":[" +
                    "{" +
                    "\"Effect\":\"Allow\"," +
                    "\"Principal\":{\"AWS\":[\"*\"]}," +
                    "\"Action\":[\"s3:GetBucketLocation\",\"s3:ListBucket\"]," +
                    "\"Resource\":[\"arn:aws:s3:::" + bucketName + "\"]" +
                    "}," +
                    "{" +
                    "\"Effect\":\"Allow\"," +
                    "\"Principal\":{\"AWS\":[\"*\"]}," +
                    "\"Action\":[\"s3:GetObject\"]," +
                    "\"Resource\":[\"arn:aws:s3:::" + bucketName + "/*\"]" +
                    "}" +
                    "]" +
                    "}";
            minioClient.setBucketPolicy(SetBucketPolicyArgs.builder().bucket(bucketName).config(sb).build());
        } catch (Exception e) {
            log.error("设置 MinIO bucket 公开只读策略失败, bucket:{}", bucketName, e);
        }
    }

}
