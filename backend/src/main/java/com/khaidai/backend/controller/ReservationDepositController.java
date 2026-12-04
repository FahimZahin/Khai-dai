package com.khaidai.backend.controller;

import com.khaidai.backend.service.ReservationDeposits;
import java.net.URI;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/reservation-deposits")
public class ReservationDepositController {
    private final ReservationDeposits deposits;
    private final String frontend;

    public ReservationDepositController(ReservationDeposits deposits,
            @Value("${sslcommerz.frontend-base-url}") String frontend) {
        this.deposits = deposits;
        this.frontend = frontend.replaceAll("/+$","");
    }

    @CrossOrigin(originPatterns={"http://localhost:*","http://127.0.0.1:*","http://192.168.*:*","http://10.*:*","http://172.*:*"})
    @GetMapping("/{ref}")
    public ResponseEntity<ReservationDeposits.Receipt> status(@PathVariable String ref) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore())
                .body(deposits.receipt(ref));
    }

    @PostMapping("/callback/{kind}")
    public ResponseEntity<Void> callback(@PathVariable String kind,
            @RequestParam("tran_id") String ref,
            @RequestParam(name="val_id", required=false) String validationId) {
        if (!Set.of("success","fail","cancel","ipn").contains(kind)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        deposits.receipt(ref);
        if ("success".equals(kind) || ("ipn".equals(kind) && validationId != null)) {
            deposits.verify(ref, validationId);
        }
        if ("ipn".equals(kind)) return ResponseEntity.ok().build();

        // A browser cancellation is advisory. Only expiry or verified payment
        // can change the hold, so a forged cancel cannot cancel a paid booking.
        return ResponseEntity.status(HttpStatus.SEE_OTHER)
                .location(URI.create(frontend + "/reservations#deposit=" + ref)).build();
    }
}