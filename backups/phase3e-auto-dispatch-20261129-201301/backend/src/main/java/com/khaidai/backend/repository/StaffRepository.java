package com.khaidai.backend.repository;

import com.khaidai.backend.entity.StaffMember;
import com.khaidai.backend.entity.StaffRole;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StaffRepository extends JpaRepository<StaffMember, Long> {

    List<StaffMember> findAllByOrderByRoleAscNameAsc();

    List<StaffMember> findAllByRoleAndActiveTrueOrderByNameAsc(StaffRole role);

    long countByRoleAndActiveTrue(StaffRole role);

    boolean existsByUsernameIgnoreCase(String username);

    java.util.Optional<StaffMember> findByUsernameIgnoreCase(String username);
}