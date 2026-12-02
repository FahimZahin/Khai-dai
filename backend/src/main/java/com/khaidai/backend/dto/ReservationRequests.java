package com.khaidai.backend.dto;

import com.khaidai.backend.entity.ReservationStatus;
import jakarta.validation.constraints.*;
import java.time.LocalDateTime;

public final class ReservationRequests {

    private ReservationRequests() {}

    public record CreateReservationRequest(
        @NotBlank @Size(max = 100) String customerName,
        @NotBlank @Size(max = 30) String customerPhone,
        @Size(max = 150) String customerEmail,
        @NotNull @Min(1) @Max(20) Integer partySize,
        @NotNull Integer tableNumber,
        @NotNull LocalDateTime reservationStart,
        @NotNull @Min(30) @Max(240) Integer durationMinutes,
        @Size(max = 500) String specialRequest
    ) {}

    public record UpdateStatusRequest(
        @NotNull ReservationStatus status
    ) {}

    public record RescheduleReservationRequest(
        @NotNull @Min(1) Integer tableNumber,
        @NotNull LocalDateTime reservationStart,
        @NotNull @Min(30) @Max(240) Integer durationMinutes
    ) {}
}