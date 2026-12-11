package law.implatform.thirdparty.storage;

import law.implatform.config.props.StorageProperties;

public abstract class AbstractFileStorageAPI implements FileStorageAPI {
    protected final StorageProperties props;

    protected AbstractFileStorageAPI(StorageProperties props) {
        this.props = props;
    }
}
