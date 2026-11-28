package com.khaidai.backend.controller;

import com.khaidai.backend.dto.AdminOrderResponse;
import com.khaidai.backend.dto.ChefOrderStatusRequest;
import com.khaidai.backend.service.OrderAdminService;

import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chef/orders")
@CrossOrigin(
    originPatterns = {
        "http://localhost:*",
        "http://127.0.0.1:*",
        "http://192.168.*:*",
        "http://10.*:*",
        "http://172.*:*"
    }
)
public class ChefOrderController {

    private final OrderAdminService orderAdminService;

    public ChefOrderController(OrderAdminService orderAdminService) {
        this.orderAdminService = orderAdminService;
    }

    @GetMapping
    public List<AdminOrderResponse> getMyOrders(
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        return orderAdminService.getChefOrders(authorization);
    }

    @PatchMapping("/{orderNumber}/status")
    public AdminOrderResponse updateMyOrderStatus(
            @PathVariable String orderNumber,
            @RequestHeader(value = "Authorization", required = false)
            String authorization,
            @RequestBody(required = false)
            ChefOrderStatusRequest request
    ) {
        return orderAdminService.updateChefOrderStatus(
                orderNumber,
                request == null ? null : request.status(),
                authorization
        );
    }
}