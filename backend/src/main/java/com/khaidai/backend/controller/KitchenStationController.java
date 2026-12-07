package com.khaidai.backend.controller;

import com.khaidai.backend.entity.FoodStationAssignment;
import com.khaidai.backend.entity.KitchenStation;
import com.khaidai.backend.service.KitchenStationService;

import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/admin/kitchen/stations")
@CrossOrigin(originPatterns = {
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class KitchenStationController {

    private final KitchenStationService service;

    public KitchenStationController(KitchenStationService service) {
        this.service = service;
    }

    public record AssignmentRequest(
        Integer foodId,
        String foodName,
        KitchenStation station
    ) {}

    @GetMapping
    public List<FoodStationAssignment> list(
            @RequestHeader(value = "X-Admin-Key", required = false)
            String key) {
        return service.list(key);
    }

    @PutMapping("/{foodId}")
    public FoodStationAssignment assign(
            @PathVariable Integer foodId,
            @RequestHeader(value = "X-Admin-Key", required = false)
            String key,
            @RequestBody AssignmentRequest request) {

        return service.assign(
            foodId,
            request == null ? null : request.foodName(),
            request == null ? null : request.station(),
            key);
    }

    @DeleteMapping("/{foodId}")
    public void remove(
            @PathVariable Integer foodId,
            @RequestHeader(value = "X-Admin-Key", required = false)
            String key) {
        service.remove(foodId, key);
    }
}
