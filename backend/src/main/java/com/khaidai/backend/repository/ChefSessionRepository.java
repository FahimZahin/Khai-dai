package com.khaidai.backend.repository;

import com.khaidai.backend.entity.ChefSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Optional;

public interface ChefSessionRepository extends JpaRepository<ChefSession, Long> {

    Optional<ChefSession> findByTokenHash(String tokenHash);

    long deleteByTokenHash(String tokenHash);

    long deleteByStaffId(Long staffId);

    long deleteByExpiresAtBefore(Instant time);
}