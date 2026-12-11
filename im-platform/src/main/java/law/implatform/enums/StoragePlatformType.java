package law.implatform.enums;

import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public enum StoragePlatformType {
    /**
     * MinIO
     */
    MINIO("minio", "MinIO"),
    /**
     * 阿里云 OSS
     */
    ALIYUN("aliyun", "阿里云OSS"),

    /**
     * 未知
     */
    UNKNOWN("unknown", "未知");

    private final String code;

    private final String desc;

    public static StoragePlatformType fromCode(String code) {
        for (StoragePlatformType type : values()) {
            if (type.code.equalsIgnoreCase(code)) {
                return type;
            }
        }
        return StoragePlatformType.UNKNOWN;
    }
}
