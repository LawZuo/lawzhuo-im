package law.implatform.enums;

import lombok.AllArgsConstructor;

@AllArgsConstructor
public enum SystemType {

    FRIEND_REQUEST(10, "好友申请");

    private final Integer code;

    private final String desc;


    public Integer code() {
        return this.code;
    }
}
