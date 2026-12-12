package com.khaidai.backend.dto;

import com.khaidai.backend.entity.PaymentMethod;

import java.util.List;

public record CreateOrderRequest(
        Boolean takeaway,
        String tableToken,
        String reservationReference,
        String reservationPhone,
        String customerNote,
        PaymentMethod paymentMethod,
        List<ItemRequest> items
) {

    public record ItemRequest(
            Integer foodId,
            Integer quantity,
            String spiceLevel,
            List<AddonRequest> selectedAddons
    ) {
    }

    public record AddonRequest(
            String id
    ) {
    }
}