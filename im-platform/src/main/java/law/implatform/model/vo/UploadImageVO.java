package law.implatform.model.vo;

import lombok.Data;

/**
 * 图片上传VO
 */
@Data
public class UploadImageVO {

    // 原图
    private String originUrl;

    // 缩略图
    private String thumbUrl;

    // 图片宽度
    private int width;

    // 图片高度
    private int height;
}
