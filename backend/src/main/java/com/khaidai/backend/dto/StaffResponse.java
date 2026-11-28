package com.khaidai.backend.dto;

import com.khaidai.backend.entity.StaffRole;
import java.time.Instant;

public record StaffResponse(
        Long id,
        String name,
        StaffRole role,
        String phone,
        boolean active,
        long activeOrderCount,
        Instant createdAt,
        Instant updatedAt
) {
}