
package com.khaidai.backend.dto;

public record UpdateOrderStatusRequest(
        String status, String pickupCode
) {
}
