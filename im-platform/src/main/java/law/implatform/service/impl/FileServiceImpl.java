package law.implatform.service.impl;

import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import law.implatform.entity.FileInfo;
import law.implatform.mapper.FileInfoMapper;
import law.implatform.model.vo.UploadImageVO;
import law.implatform.service.FileService;
import law.implatform.thirdparty.storage.FileStorageAPI;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Slf4j
@Service
@RequiredArgsConstructor
public class FileServiceImpl extends ServiceImpl<FileInfoMapper, FileInfo> implements FileService {

    private final FileStorageAPI fileStorageAPI;

    @Override
    public String uploadFile(MultipartFile file) {
        return "";
    }

    @Override
    public UploadImageVO uploadImage(MultipartFile file) {
        String url = fileStorageAPI.upload("/image/", file);
        log.info("获取到上传图片的路径 {}", url);
        UploadImageVO uploadImageVO = new UploadImageVO();
        uploadImageVO.setOriginUrl(url);
        uploadImageVO.setThumbUrl(url);
        return uploadImageVO;
    }
}
