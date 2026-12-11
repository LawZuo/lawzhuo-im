package law.implatform.controller;

import law.imcommon.util.R;
import law.implatform.model.vo.UploadImageVO;
import law.implatform.service.FileService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 文件上传
 */
@Slf4j
@RestController
@RequestMapping("/upload")
@RequiredArgsConstructor
public class FileController {

    private final FileService fileService;

    @PostMapping("/avatar")
    public R<UploadImageVO> uploadImage(@RequestParam("file") MultipartFile file) {
        log.info("上传头像");
        return R.success(fileService.uploadImage(file));
    }
}
