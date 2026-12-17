package law.implatform.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import jakarta.annotation.PostConstruct;
import law.implatform.config.props.StorageProperties;
import law.implatform.contant.Constant;
import law.implatform.entity.FileInfo;
import law.implatform.enums.FileType;
import law.implatform.enums.ResultCode;
import law.implatform.exception.GlobalException;
import law.implatform.mapper.FileInfoMapper;
import law.implatform.model.vo.UploadImageVO;
import law.implatform.service.FileService;
import law.implatform.thirdparty.storage.FileStorageAPI;
import law.implatform.util.FileUtil;
import law.implatform.util.ImageUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.DigestUtils;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.util.Date;
import java.util.Objects;

/**
 * 文件上传服务
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FileServiceImpl extends ServiceImpl<FileInfoMapper, FileInfo> implements FileService {

    private final FileStorageAPI fileStorageAPI;
    private final StorageProperties properties;

    @PostConstruct
    public void init(){
        if(fileStorageAPI != null){
            fileStorageAPI.ensureBucket();
        }
    }

    @Override
    public String uploadFile(MultipartFile file) {
        try {
            // 1. 文件名长度校验
            checkFileNameLength(file);

            // 2. 文件大小校验
            if (file.getSize() > Constant.MAX_FILE_SIZE) {
                throw new GlobalException(ResultCode.PROGRAM_ERROR, "文件大小不能超过20M");
            }

            // 3. 判断文件是否已存在（复用）
            String md5 = DigestUtils.md5DigestAsHex(file.getInputStream());
            FileInfo fileInfo = findByMd5(md5, FileType.FILE.code());
            if (!Objects.isNull(fileInfo)) {
                // 更新上传时间
                fileInfo.setUploadTime(new Date());
                this.updateById(fileInfo);
                return fileInfo.getFilePath();
            }

            // 4. 上传
            String fileName = fileStorageAPI.upload(properties.getFilePath(), file);
            if (StringUtils.isEmpty(fileName)) {
                throw new GlobalException(ResultCode.PROGRAM_ERROR, "文件上传失败");
            }
            String url = generUrl(FileType.FILE, fileName);

            // 5. 保存文件
            saveFileInfo(file, md5, url);
            log.info("文件文件成功,url:{}", url);
            return url;
        } catch (IOException e) {
            log.error("上传文件失败，{}", e.getMessage(), e);
            throw new GlobalException(ResultCode.PROGRAM_ERROR, "上传文件失败");
        }
    }

    @Transactional
    @Override
    public UploadImageVO uploadImage(MultipartFile file, Boolean isPermanent, Long thumbSize) {
        try {
            // 1. 文件名长度校验
            checkFileNameLength(file);

            // 2. 文件大小校验
            if (file.getSize() > Constant.MAX_IMAGE_SIZE) {
                throw new GlobalException(ResultCode.PROGRAM_ERROR, "图片大小不能超过20M");
            }

            // 3. 文件格式校验
            if (!FileUtil.isImage(file.getOriginalFilename())) {
                throw new GlobalException(ResultCode.PROGRAM_ERROR, "图片格式不合法");
            }

            UploadImageVO vo = new UploadImageVO();
            // 获取图片长度和宽度
            BufferedImage bufferedImage = ImageIO.read(file.getInputStream());
            if (!Objects.isNull(bufferedImage)) {
                vo.setWidth(bufferedImage.getWidth());
                vo.setHeight(bufferedImage.getHeight());
            }

            // 如果文件已存在，直接复用
            String md5 = DigestUtils.md5DigestAsHex(file.getInputStream());
            FileInfo fileInfo = findByMd5(md5, FileType.IMAGE.code());
            if (!Objects.isNull(fileInfo)) {
                // 更新上传时间和持久化标记
                fileInfo.setIsPermanent(isPermanent || fileInfo.getIsPermanent());
                fileInfo.setUploadTime(new Date());
                this.updateById(fileInfo);
                // 返回
                vo.setOriginUrl(fileInfo.getFilePath());
                vo.setThumbUrl(fileInfo.getCompressedPath());
                return vo;
            }

            // 上传原图
            String fileName = fileStorageAPI.upload(properties.getImagePath(), file);
            if (StringUtils.isEmpty(fileName)) {
                throw new GlobalException(ResultCode.PROGRAM_ERROR, "图片上传失败");
            }

            vo.setOriginUrl(generUrl(FileType.IMAGE, fileName));
            if (file.getSize() > thumbSize * 1024) {
                // 大于缩略图阈值的文件需上传缩略图
                byte[] imageByte = ImageUtil.compressForScale(file.getBytes(), thumbSize);
                String thumbFileName = fileStorageAPI.upload(properties.getImagePath(),
                        file.getOriginalFilename(), imageByte, file.getContentType());
                if (StringUtils.isEmpty(thumbFileName)) {
                    throw new GlobalException(ResultCode.PROGRAM_ERROR, "图片上传失败");
                }
                vo.setThumbUrl(generUrl(FileType.IMAGE, thumbFileName));
                // 保存文件信息
                saveImageFileInfo(file, md5, vo.getOriginUrl(), vo.getThumbUrl(), isPermanent);
            } else {
                // 小于阈值，用原图充当缩略图
                vo.setThumbUrl(generUrl(FileType.IMAGE, fileName));
                // 保存文件信息,由于缩略图不允许删除，此时原图也不允许删除
                saveImageFileInfo(file, md5, vo.getOriginUrl(), vo.getThumbUrl(), true);
            }
            log.info("文件图片成功,url:{}", vo.getOriginUrl());
            return vo;
        } catch (IOException e) {
            log.error("上传图片失败，{}", e.getMessage(), e);
            throw new GlobalException(ResultCode.PROGRAM_ERROR, "上传图片失败");
        }
    }

    private void saveImageFileInfo(MultipartFile file, String md5, String filePath, String compressedPath,
                                   Boolean isPermanent) throws IOException {
        FileInfo fileInfo = new FileInfo();
        fileInfo.setFileName(file.getOriginalFilename());
        fileInfo.setFileSize(file.getSize());
        fileInfo.setFileType(FileType.IMAGE.code());
        fileInfo.setFilePath(filePath);
        fileInfo.setCompressedPath(compressedPath);
        fileInfo.setMd5(md5);
        fileInfo.setIsPermanent(isPermanent);
        fileInfo.setUploadTime(new Date());
        this.save(fileInfo);
    }

    private void saveFileInfo(MultipartFile file, String md5, String filePath) throws IOException {
        FileInfo fileInfo = new FileInfo();
        fileInfo.setFileName(file.getOriginalFilename());
        fileInfo.setFileSize(file.getSize());
        fileInfo.setFileType(FileType.FILE.code());
        fileInfo.setFilePath(filePath);
        fileInfo.setMd5(md5);
        fileInfo.setIsPermanent(false);
        fileInfo.setUploadTime(new Date());
        this.save(fileInfo);
    }

    private String generUrl(FileType fileType, String fileName) {
        return fileStorageAPI.getFileUrl(getBucketPath(fileType), fileName);
    }

    private String getBucketPath(FileType fileType) {
        return switch (fileType) {
            case FILE -> properties.getFilePath();
            case IMAGE -> properties.getImagePath();
            case VIDEO -> properties.getVideoPath();
        };
    }

    private void checkFileNameLength(MultipartFile file) {
        if (file.getOriginalFilename().length() > Constant.MAX_FILE_NAME_LENGTH) {
            throw new GlobalException("文件名长度不能超过" + Constant.MAX_FILE_NAME_LENGTH);
        }
    }

    private FileInfo findByMd5(String md5, Integer fileType) {
        LambdaQueryWrapper<FileInfo> wrapper = Wrappers.lambdaQuery();
        wrapper.eq(FileInfo::getMd5, md5);
        wrapper.eq(FileInfo::getFileType, fileType);
        wrapper.last("limit 1");
        return getOne(wrapper);
    }
}
