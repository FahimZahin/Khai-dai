package com.khaidai.backend.service;

import com.khaidai.backend.dto.AdminOrderResponse;
import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.OrderRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class WaiterOrderService {

    private final OrderRepository orderRepository;
    private final WaiterAuthService waiterAuthService;

    public WaiterOrderService(
            OrderRepository orderRepository,
            WaiterAuthService waiterAuthService
    ) {
        this.orderRepository = orderRepository;
        this.waiterAuthService = waiterAuthService;
    }

    @Transactional(readOnly = true)
    public List<AdminOrderResponse> getQueue(String authorization) {
        var waiter = waiterAuthService.authenticate(authorization);

        return orderRepository
                .findAllByRestaurantTable_AssignedWaiter_IdAndStatusOrderByCreatedAtAsc(
                        waiter.chefId(), OrderStatus.READY
                )
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminOrderResponse> getHistory(String authorization) {
        var waiter = waiterAuthService.authenticate(authorization);

        return orderRepository
                .findAllByRestaurantTable_AssignedWaiter_IdAndStatusInOrderByCreatedAtDesc(
                        waiter.chefId(), List.of(OrderStatus.SERVED)
                )
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public AdminOrderResponse markServed(
            String orderNumber,
            String authorization
    ) {
        var waiter = waiterAuthService.authenticate(authorization);

        RestaurantOrder order = orderRepository
                .findByOrderNumberForUpdate(orderNumber)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Order not found."
                ));

        if (order.getRestaurantTable().getAssignedWaiter() == null ||
                !order.getRestaurantTable().getAssignedWaiter().getId().equals(waiter.chefId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "This order belongs to a table that is not assigned to you."
            );
        }

        if (order.getStatus() != OrderStatus.READY) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only READY orders can be marked as SERVED."
            );
        }

        order.setStatus(OrderStatus.SERVED);

        return toResponse(orderRepository.save(order));
    }

    private AdminOrderResponse toResponse(RestaurantOrder order) {
        List<AdminOrderResponse.ItemResponse> items =
                order.getItems().stream()
                .map(item -> new AdminOrderResponse.ItemResponse(
                        item.getFoodId(),
                        item.getFoodName(),
                        item.getQuantity(),
                        item.getUnitPrice(),
                        item.getLineTotal(),
                        item.getSpiceLevel(),
                        item.getPreparationTimeMinutes(),
                        item.getSelectedAddons().stream()
                                .map(addon ->
                                        new AdminOrderResponse.AddonResponse(
                                                addon.getName(),
                                                addon.getPrice()
                                        )
                                ).toList()
                )).toList();

        StaffMember chef = order.getAssignedChef();

        return new AdminOrderResponse(
                order.getId(),
                order.getOrderNumber(),
                order.getRestaurantTable().getTableNumber(),
                order.getStatus(),
                order.getTotalAmount(),
                order.getTotalPreparationWorkMinutes(),
                order.getCustomerNote(),
                order.getCreatedAt(),
                order.getUpdatedAt(),
                null,
                null,
                null,
                null,
                null,
                null,
                chef == null ? null : chef.getId(),
                chef == null ? null : chef.getName(),
                items
        );
    }
}