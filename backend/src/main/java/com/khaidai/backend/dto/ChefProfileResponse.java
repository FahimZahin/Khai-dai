package com.khaidai.backend.dto;

public record ChefProfileResponse(
        Long chefId,
        String name,
        String username,
        String role
) {
}