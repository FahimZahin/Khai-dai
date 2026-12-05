package com.khaidai.backend.controller;

import com.khaidai.backend.dto.ReservationRequests;
import com.khaidai.backend.dto.ReservationResponse;
import com.khaidai.backend.service.ReservationService;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/reservations")
@CrossOrigin(originPatterns = {
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class ReservationController {

    private final ReservationService reservationService;

    private final com.khaidai.backend.service.ReservationDeposits deposits;

    public ReservationController(ReservationService reservationService,
            com.khaidai.backend.service.ReservationDeposits deposits) {
        this.deposits = deposits;
        this.reservationService = reservationService;
    }

    @PutMapping("/receipt/{reference}/check-in")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void guestCheckIn(@PathVariable String reference) {
        reservationService.checkInGuest(reference);
    }

    @GetMapping("/availability")
    public List<Integer> getAvailableTables(
        @RequestParam LocalDateTime start,
        @RequestParam(defaultValue = "90") Integer durationMinutes,
        @RequestParam(defaultValue = "1") int partySize
    ) {
        return reservationService.getAvailableTables(
            start, durationMinutes, partySize
        );
    }

    @PostMapping
    public ResponseEntity<com.khaidai.backend.service.ReservationDeposits.Checkout> create(
        @Valid @RequestBody
        ReservationRequests.CreateReservationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(deposits.start(request));
    }
}