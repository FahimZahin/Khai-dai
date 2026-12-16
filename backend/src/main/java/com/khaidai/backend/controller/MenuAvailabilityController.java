package com.khaidai.backend.controller;

import com.khaidai.backend.service.MenuCatalog;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/menu")
@CrossOrigin(originPatterns = {
    "http://localhost:*", "http://127.0.0.1:*", "http://192.168.*:*",
    "http://10.*:*", "http://172.*:*"
})
public class MenuAvailabilityController {
    private final JdbcTemplate jdbc;
    private final String adminKey;

    public MenuAvailabilityController(JdbcTemplate jdbc,
            @Value("${khaidai.admin.api-key:}") String adminKey) {
        this.jdbc = jdbc;
        this.adminKey = adminKey;
    }

    public record Availability(Boolean available) {}

    @PutMapping("/{foodId}/availability")
    public Availability setAvailability(@PathVariable int foodId,
            @RequestBody Availability change,
            @RequestHeader(value = "X-Admin-Key", required = false) String key) {
        if (adminKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
        if (key == null || !MessageDigest.isEqual(adminKey.getBytes(StandardCharsets.UTF_8),
                key.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        if (com.khaidai.backend.controller.MenuStudio.find(jdbc,foodId) == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        if (change == null || change.available() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (change.available()) {
            jdbc.update("delete from sold_out_dishes where food_id=?", foodId);
        } else {
            jdbc.update("insert into sold_out_dishes(food_id) values (?) on conflict do nothing", foodId);
        }
        return change;
    }
}
