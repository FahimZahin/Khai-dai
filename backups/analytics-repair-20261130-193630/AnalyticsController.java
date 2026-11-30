package com.khaidai.backend.controller;

import com.khaidai.backend.dto.SalesAnalyticsResponse;
import com.khaidai.backend.service.AnalyticsService;

import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin/analytics")
@CrossOrigin(
    originPatterns = {
        "http://localhost:*",
        "http://127.0.0.1:*",
        "http://192.168.*:*",
        "http://10.*:*",
        "http://172.*:*"
    }
)
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(
            AnalyticsService analyticsService
    ) {
        this.analyticsService = analyticsService;
    }

    @GetMapping
    public SalesAnalyticsResponse getAnalytics(
            @RequestParam LocalDate from,
            @RequestParam LocalDate to,
            @RequestHeader(
                    value = "X-Admin-Key",
                    required = false
            )
            String adminKey
    ) {
        return analyticsService.getAnalytics(
                from,
                to,
                adminKey
        );
    }
}