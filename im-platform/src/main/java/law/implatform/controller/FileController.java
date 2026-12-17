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

    /**
     * 上传图片
     * 上传图片,上传后返回原图和缩略图的url
     */
    @PostMapping("/image")
    public R<UploadImageVO> uploadImage(@RequestParam("file") MultipartFile file,
                                             @RequestParam(defaultValue = "true") Boolean isPermanent,
                                             @RequestParam(defaultValue = "50") Long thumbSize) {
        return R.success(fileService.uploadImage(file, isPermanent, thumbSize));
    }


    /**
     * 上传文件
     * 上传文件，上传后返回文件url
     */
    @PostMapping("/file")
    public R<String> uploadFile(@RequestParam("file") MultipartFile file) {
        return R.success(fileService.uploadFile(file));
    }
}
