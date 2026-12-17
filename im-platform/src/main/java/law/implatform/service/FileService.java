package law.implatform.service;

import com.baomidou.mybatisplus.extension.service.IService;
import law.implatform.entity.FileInfo;
import law.implatform.model.vo.UploadImageVO;
import org.springframework.web.multipart.MultipartFile;

public interface FileService extends IService<FileInfo> {

    // 上传文件
    String uploadFile(MultipartFile file);

    // 上传图片
    UploadImageVO uploadImage(MultipartFile file,Boolean isPermanent,Long thumbSize);
}
