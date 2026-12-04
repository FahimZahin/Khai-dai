package com.khaidai.backend.service;

import com.khaidai.backend.entity.Reservation;
import com.khaidai.backend.entity.ReservationStatus;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class HourlyArrivalsTests {
    private Reservation booking(String start, int party, ReservationStatus status) {
        var r = new Reservation();
        r.setReservationStart(LocalDateTime.parse(start));
        r.setPartySize(party);
        r.setStatus(status);
        return r;
    }

    @Test
    void combinesDatesAndCountsEachEligibleBookingOnlyInItsStartHour() {
        var hours = HourlyArrivals.summarize(List.of(
            booking("2026-12-04T19:00", 8, ReservationStatus.CONFIRMED),
            booking("2026-12-05T19:59", 3, ReservationStatus.COMPLETED),
            booking("2026-12-05T20:00", 2, ReservationStatus.CONFIRMED),
            booking("2026-12-05T00:00", 1, ReservationStatus.COMPLETED),
            booking("2026-12-05T19:15", 6, ReservationStatus.PENDING),
            booking("2026-12-05T19:30", 4, ReservationStatus.CANCELLED),
            booking("2026-12-05T19:45", 5, ReservationStatus.NO_SHOW)
        ));
        assertEquals(24, hours.size());
        assertEquals(2L, hours.get(19).groups());
        assertEquals(11L, hours.get(19).guests());
        assertEquals(2L, hours.get(20).guests());
        assertEquals(1L, hours.get(0).groups());
        assertEquals(4L, hours.stream().mapToLong(h -> h.groups()).sum());
        assertEquals(14L, hours.stream().mapToLong(h -> h.guests()).sum());
    }

    @Test
    void emptyReportContainsAllHoursInOrderWithZeroCounts() {
        var hours = HourlyArrivals.summarize(List.of());
        assertEquals(24, hours.size());
        for (int i = 0; i < 24; i++) {
            assertEquals(i, hours.get(i).hour());
            assertEquals(0L, hours.get(i).groups());
            assertEquals(0L, hours.get(i).guests());
        }
    }
}