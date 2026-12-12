package com.khaidai.backend.repository;
import com.khaidai.backend.entity.StaffMember;
import com.khaidai.backend.entity.StaffRole;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
public interface StaffRepository extends JpaRepository<StaffMember,Long>{
List<StaffMember> findAllByOrderByRoleAscNameAsc();
List<StaffMember> findAllByRoleAndActiveTrueOrderByNameAsc(StaffRole role);
long countByRoleAndActiveTrue(StaffRole role);
boolean existsByUsernameIgnoreCase(String username);
Optional<StaffMember> findByUsernameIgnoreCase(String username);
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select s from StaffMember s where s.role=:role and s.active=true and coalesce(s.dispatchPaused,false)=false and not exists (select c.tableId from TableCleaning c where c.waiterId=s.id) and exists (select x.id from ChefSession x where x.staffId=s.id and x.expiresAt>CURRENT_TIMESTAMP) order by s.name asc,s.id asc")
List<StaffMember> findActiveWaitersForDispatch(@Param("role") StaffRole role);
}