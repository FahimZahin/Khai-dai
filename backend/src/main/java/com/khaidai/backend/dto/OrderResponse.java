
package com.khaidai.backend.dto;

import com.khaidai.backend.entity.OrderStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record OrderResponse(
        String pickupCode,
        Integer packingFee,
        Instant pickupAt,
        Long id,
        String orderNumber,
        Integer tableNumber,
        OrderStatus status,
        BigDecimal totalAmount,
        BigDecimal foodSubtotal,
        BigDecimal reservationCredit,
        Integer totalPreparationWorkMinutes,
        Instant createdAt,
        List<ItemResponse> items
) {

    public record ItemResponse(
            String kitchenState,
            Instant cookStarted,
            Integer foodId,
            String foodName,
            Integer quantity,
            BigDecimal unitPrice,
            BigDecimal lineTotal,
            String spiceLevel,
            Integer preparationTimeMinutes,
            List<AddonResponse> selectedAddons
    ) {
    }

    public record AddonResponse(
            String name,
            BigDecimal price
    ) {
    }
}
