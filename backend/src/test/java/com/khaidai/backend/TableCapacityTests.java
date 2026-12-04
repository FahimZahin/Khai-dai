package com.khaidai.backend;

import com.khaidai.backend.dto.ReservationRequests;
import com.khaidai.backend.entity.RestaurantTable;
import com.khaidai.backend.repository.TableRepository;
import com.khaidai.backend.service.ReservationService;
import com.khaidai.backend.service.TableAdminService;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = "khaidai.admin.api-key=capacity-test")
class TableCapacityTests {
    @Autowired TableRepository tables;
    @Autowired ReservationService bookings;
    @Autowired TableAdminService admin;

    @Test
    void availabilityCreationReschedulingAndCapacityChangesRespectSeats() {
        String key = "capacity-test";
        tables.saveAndFlush(new RestaurantTable(81, UUID.randomUUID().toString()));
        tables.saveAndFlush(new RestaurantTable(82, UUID.randomUUID().toString()));
        var start = LocalDateTime.now().plusDays(3);
        assertTrue(bookings.getAvailableTables(start, 60, 6).contains(81));
        admin.setCapacity(81, 4, key);
        admin.setCapacity(82, 6, key);

        assertTrue(bookings.getAvailableTables(start, 60, 4).contains(81));
        assertFalse(bookings.getAvailableTables(start, 60, 6).contains(81));
        assertTrue(bookings.getAvailableTables(start, 60, 6).contains(82));

        var tooSmall = new ReservationRequests.CreateReservationRequest(
            "Capacity test", "01700000000", "test@example.com", 6, 81, start, 60, null);
        assertEquals(409, assertThrows(ResponseStatusException.class,
            () -> bookings.create(tooSmall, "capacity-test-small")).getStatusCode().value());

        var fits = new ReservationRequests.CreateReservationRequest(
            "Capacity test", "01700000000", "test@example.com", 6, 82, start, 60, null);
        var booking = bookings.create(fits, "capacity-test-fits");
        assertEquals(409, assertThrows(ResponseStatusException.class,
            () -> admin.setCapacity(82, 5, key)).getStatusCode().value());

        // Simulate the verified deposit so rescheduling reaches the capacity check.
        jdbc.update("update reservations set deposit_state='PAID' where id=?", booking.id());
        var move = new ReservationRequests.RescheduleReservationRequest(81, start, 60);
        assertEquals(409, assertThrows(ResponseStatusException.class,
            () -> bookings.reschedule(booking.id(), move, key)).getStatusCode().value());
        assertEquals(6, tables.findByTableNumber(82).orElseThrow().getSeatCapacity().intValue());
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
}