package com.khaidai.backend.dto;

import com.khaidai.backend.entity.StaffRole;

public final class StaffRequests {

    private StaffRequests() {
    }

    public record CreateStaffRequest(
            String name,
            StaffRole role,
            String phone
    ) {
    }

    public record UpdateStaffRequest(
            String name,
            String phone
    ) {
    }

    public record ActiveRequest(Boolean active) {
    }

    public record SetCredentialsRequest(
            String username,
            String password
    ) {
    }

    public record AssignChefRequest(Long chefId) {
    }

    public record AssignWaiterRequest(Long waiterId) {
    }
}