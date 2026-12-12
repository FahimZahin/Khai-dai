package com.khaidai.backend.controller;

import com.khaidai.backend.dto.CreateOrderRequest;
import com.khaidai.backend.entity.PaymentMethod;
import com.khaidai.backend.service.*;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@CrossOrigin(originPatterns={
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class CounterController {

    private final KitchenStationService auth;
    private final OrderService orders;
    private final OrderAdminService admin;

    public CounterController(
            KitchenStationService auth,
            OrderService orders,
            OrderAdminService admin
    ) {
        this.auth = auth;
        this.orders = orders;
        this.admin = admin;
    }

    public record Sale(
        String phone,
        String name,
        String note,
        Integer fee,
        BigDecimal total,
        List<CreateOrderRequest.ItemRequest> items
    ) {}

    public record Slip(
        String orderNumber,
        String pickupCode,
        BigDecimal totalAmount
    ) {}

    @PostMapping("/api/admin/orders/counter")
    @Transactional
    public Slip confirm(
            @RequestHeader("X-Admin-Key") String key,
            @RequestBody Sale sale
    ) {

        auth.validate(key);

        String phone = sale.phone() == null
            ? ""
            : sale.phone().replaceAll("[ ()-]","");

        if (!phone.matches("(?:[+]88)?01[3-9][0-9]{8}")) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Valid mobile number required."
            );
        }

        if (
            sale.fee() == null ||
            sale.fee() != orders.packing()
        ) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Reload packing fee."
            );
        }

        String name =
            sale.name() == null || sale.name().isBlank()
                ? "Walk-in"
                : sale.name().trim();

        var pickup = new CreateOrderRequest.Pickup(
            name,
            phone,
            null,
            sale.fee()
        );

        var created = orders.createOrder(
            new CreateOrderRequest(
                pickup,
                true,
                null,
                null,
                null,
                sale.note(),
                PaymentMethod.CASH,
                sale.items()
            )
        );

        if (
            sale.total() == null ||
            created.totalAmount().compareTo(sale.total()) != 0
        ) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Menu price changed."
            );
        }

        admin.updateOrderStatus(
            created.orderNumber(),
            "ACCEPTED",
            key
        );

        return new Slip(
            created.orderNumber(),
            created.pickupCode(),
            created.totalAmount()
        );
    }
}
