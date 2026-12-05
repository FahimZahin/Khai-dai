package com.khaidai.backend.dto;

import com.khaidai.backend.entity.Reservation;
import com.khaidai.backend.entity.ReservationStatus;
import java.time.Instant;
import java.time.LocalDateTime;

public record ReservationResponse(
    Long id,
    Integer tableNumber,
    String customerName,
    String customerPhone,
    String customerEmail,
    Integer partySize,
    LocalDateTime reservationStart,
    LocalDateTime reservationEnd,
    Integer durationMinutes,
    ReservationStatus status,
    String specialRequest,
    String depositState,
    String depositReference,
    Instant checkedInAt,
    String depositCreditOrderNumber,
    Instant createdAt
) {
    public static ReservationResponse from(Reservation r) {
        return new ReservationResponse(
            r.getId(),
            r.getRestaurantTable().getTableNumber(),
            r.getCustomerName(),
            r.getCustomerPhone(),
            r.getCustomerEmail(),
            r.getPartySize(),
            r.getReservationStart(),
            r.getReservationEnd(),
            r.getDurationMinutes(),
            r.getStatus(),
            r.getSpecialRequest(),
            r.getDepositState(),
            r.getDepositReference(),
            r.getCheckedInAt(),
            r.getDepositCreditOrderNumber(),
            r.getCreatedAt()
        );
    }
}