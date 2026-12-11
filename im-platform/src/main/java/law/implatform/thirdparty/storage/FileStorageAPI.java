package law.implatform.thirdparty.storage;

import org.springframework.web.multipart.MultipartFile;

public interface FileStorageAPI {

    /**
     * 启动时确保桶可用
     */
    void ensureBucket();

    /**
     * 上传文件，返回预览图片
     */
    String upload(MultipartFile file);
}
