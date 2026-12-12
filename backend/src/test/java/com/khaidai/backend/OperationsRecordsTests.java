package com.khaidai.backend;

import static org.junit.jupiter.api.Assertions.*;

import com.khaidai.backend.controller.*;
import com.khaidai.backend.entity.RestaurantTable;
import com.khaidai.backend.repository.TableRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(
    properties = {
        "khaidai.admin.api-key=station-test",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test",
    }
)
@Transactional
class OperationsRecordsTests {

    final String key = "station-test";

    @Autowired
    ManagerRecordsController records;

    @Autowired
    ServicePlanningController planning;

    @Autowired
    TableRepository tables;

    @Autowired
    JdbcTemplate db;

    @Test
    void countedCashRequiresExplanationAndStoresOneSnapshot() {
        var day = LocalDate.of(2025, 1, 3);
        assertThrows(ResponseStatusException.class, () ->
            records.close(key, new ManagerRecordsController.Close(day, BigDecimal.ONE, "Shift manager", ""))
        );
        var close = new ManagerRecordsController.Close(
            day,
            BigDecimal.ONE,
            "Shift manager",
            "Drawer over by one"
        );
        records.close(key, close);
        assertEquals("Shift manager", records.closes(key).get(0).get("manager_name"));
        assertThrows(ResponseStatusException.class, () -> records.close(key, close));
    }

    @Test
    void redemptionNormalizesPhonesAndCannotUseTheSameVisitTwice() {
        var t = tables.saveAndFlush(new RestaurantTable(345, "rewards-test-table"));
        for (String status : new String[] { "COMPLETED", "COMPLETED", "NO_SHOW" }) {
            db.update(
                """
                insert into reservations(table_id,customer_name,customer_phone,party_size,reservation_start,
                reservation_end,duration_minutes,status,created_at,updated_at)
                values(?,?,?,2,current_timestamp,current_timestamp,60,?,current_timestamp,current_timestamp)
                """,
                t.getId(),
                "Loyal guest",
                "01712345678",
                status
            );
        }
        records.configure(key, new ManagerRecordsController.Rule("House dessert", 2));
        var guest = new ManagerRecordsController.Lookup("+8801712345678");
        assertThrows(
            ResponseStatusException.class,
            () -> records.eligible("wrong-key")
        );

        var earned = records.eligible(key).stream()
            .filter(g -> g.phone().equals("01712345678"))
            .findFirst()
            .orElseThrow();

        assertEquals(2, earned.visits());
        assertEquals(1, earned.rewards());
        var before = records.lookup(key, guest);
        assertEquals(2, before.unused().size());
        long rule = ((Number) before.rule().get(0).get("id")).longValue();
        var command = new ManagerRecordsController.Redeem(guest.phone(), rule, before.unused().get(0));
        records.redeem(key, command);
        assertTrue(
            records.eligible(key).stream()
                .noneMatch(g -> g.phone().equals("01712345678"))
        );
        assertTrue(records.lookup(key, guest).unused().isEmpty());
        assertEquals("House dessert", records.lookup(key, guest).history().get(0).get("reward_name"));
        assertThrows(ResponseStatusException.class, () -> records.redeem(key, command));
    }

    @Test
    void planningUsesTheCatalogAndRequiresManagerAccess() {
        assertFalse(planning.plan(key).dishes().isEmpty());
        assertThrows(ResponseStatusException.class, () -> planning.plan("invalid"));
    }
}
