package com.khaidai.backend.service;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ReservationCreditBoundaryTests {
    @Test
    void thresholdIncludesExactlyFifteenHundredTaka() {
        assertFalse(OrderService.qualifiesForReservationCredit(new BigDecimal("1499")));
        assertFalse(OrderService.qualifiesForReservationCredit(new BigDecimal("1499.99")));
        assertTrue(OrderService.qualifiesForReservationCredit(new BigDecimal("1500")));
        assertTrue(OrderService.qualifiesForReservationCredit(new BigDecimal("1500.00")));
        assertTrue(OrderService.qualifiesForReservationCredit(new BigDecimal("1500.01")));
        assertTrue(OrderService.qualifiesForReservationCredit(new BigDecimal("1600")));
    }
}