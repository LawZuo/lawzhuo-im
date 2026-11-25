package law.implatform.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import law.implatform.entity.GroupMember;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface GroupMemberMapper extends BaseMapper<GroupMember> {
}
