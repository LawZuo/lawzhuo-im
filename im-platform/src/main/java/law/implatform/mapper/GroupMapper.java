package law.implatform.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import law.implatform.entity.Group;
import law.implatform.model.vo.GroupVO;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface GroupMapper extends BaseMapper<Group> {
}
