package com.khaidai.backend.dto;

import java.time.Instant;

public record ChefAuthResponse(
        String token,
        String tokenType,
        Instant expiresAt,
        Long chefId,
        String name,
        String username,
        String role
) {
}