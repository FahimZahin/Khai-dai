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

    public ReservationController(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    @GetMapping("/availability")
    public List<Integer> getAvailableTables(
        @RequestParam LocalDateTime start,
        @RequestParam(defaultValue = "90") Integer durationMinutes
    ) {
        return reservationService.getAvailableTables(
            start, durationMinutes
        );
    }

    @PostMapping
    public ResponseEntity<ReservationResponse> create(
        @Valid @RequestBody
        ReservationRequests.CreateReservationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(reservationService.create(request));
    }
}