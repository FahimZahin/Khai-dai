package com.khaidai.backend.dto;

public final class ChefAuthRequests {

    private ChefAuthRequests() {
    }

    public record LoginRequest(
            String username,
            String password
    ) {
    }
}