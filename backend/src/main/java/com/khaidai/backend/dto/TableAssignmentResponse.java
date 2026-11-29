package com.khaidai.backend.dto;

public record TableAssignmentResponse(
        Long tableId,
        Integer tableNumber,
        boolean active,
        Long assignedWaiterId,
        String assignedWaiterName
) {
}