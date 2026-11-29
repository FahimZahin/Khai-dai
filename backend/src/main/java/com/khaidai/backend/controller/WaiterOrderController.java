package com.khaidai.backend.controller;

import com.khaidai.backend.dto.AdminOrderResponse;
import com.khaidai.backend.service.WaiterOrderService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/waiter/orders")
@CrossOrigin(originPatterns = {
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class WaiterOrderController {

    private final WaiterOrderService waiterOrderService;

    public WaiterOrderController(WaiterOrderService waiterOrderService) {
        this.waiterOrderService = waiterOrderService;
    }

    @GetMapping
    public List<AdminOrderResponse> getQueue(
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        return waiterOrderService.getQueue(authorization);
    }

    @GetMapping("/history")
    public List<AdminOrderResponse> getHistory(
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        return waiterOrderService.getHistory(authorization);
    }

    @PatchMapping("/{orderNumber}/served")
    public AdminOrderResponse markServed(
            @PathVariable String orderNumber,
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        return waiterOrderService.markServed(orderNumber, authorization);
    }
}