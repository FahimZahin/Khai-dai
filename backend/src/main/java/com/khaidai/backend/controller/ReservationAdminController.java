package com.khaidai.backend.controller;

import com.khaidai.backend.dto.ReservationRequests;
import com.khaidai.backend.dto.ReservationResponse;
import com.khaidai.backend.service.ReservationService;

import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;

import java.util.List;

@RestController
@RequestMapping("/api/admin/reservations")
@CrossOrigin(originPatterns = {
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class ReservationAdminController {

    private final ReservationService reservationService;

    public ReservationAdminController(
        ReservationService reservationService
    ) {
        this.reservationService = reservationService;
    }

    @GetMapping
    public List<ReservationResponse> getAll(
        @RequestHeader(value = "X-Admin-Key", required = false)
        String adminKey
    ) {
        return reservationService.getAll(adminKey);
    }

    @PutMapping("/{id}/check-in")
    public ReservationResponse checkIn(@PathVariable Long id,
            @RequestHeader(value = "X-Admin-Key", required = false) String key) {
        return reservationService.checkIn(id, key);
    }

    @PatchMapping("/{id}/status")
    public ReservationResponse updateStatus(
        @PathVariable Long id,
        @RequestHeader(value = "X-Admin-Key", required = false)
        String adminKey,
        @RequestBody ReservationRequests.UpdateStatusRequest request
    ) {
        return reservationService.updateStatus(id, request, adminKey);
    }

    @PatchMapping("/{id}/reschedule")
    public ReservationResponse reschedule(
        @PathVariable Long id,
        @RequestHeader(value = "X-Admin-Key", required = false)
        String adminKey,
        @Valid @RequestBody
        ReservationRequests.RescheduleReservationRequest request
    ) {
        return reservationService.reschedule(id, request, adminKey);
    }
}