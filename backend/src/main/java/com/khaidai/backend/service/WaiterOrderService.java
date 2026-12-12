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
                .deliveryQueue(waiter.chefId(), java.time.Instant.now().minusSeconds(120))
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AdminOrderResponse> getHistory(String authorization) {
        var waiter = waiterAuthService.authenticate(authorization);

        return orderRepository
                .deliveryHistory(waiter.chefId())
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

        if (order.isTakeaway() || order.usesStations()) throw new ResponseStatusException(HttpStatus.CONFLICT, "Serve station tasks separately.");
        if (order.getStatus() == OrderStatus.READY &&
                !waiter.chefId().equals(order.getDeliveryWaiterId()) &&
                order.deliveryStart().isAfter(java.time.Instant.now().minusSeconds(120))) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "This delivery is assigned to another waiter."
            );
        }

        if (order.getStatus() != OrderStatus.READY) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only READY orders can be marked as SERVED."
            );
        }

        order.setDeliveryWaiterId(waiter.chefId());
        order.setStatus(OrderStatus.SERVED);

        return toResponse(orderRepository.save(order));
    }

    private AdminOrderResponse toResponse(RestaurantOrder order) {
        List<AdminOrderResponse.ItemResponse> items =
                order.getItems().stream()
                .map(item -> new AdminOrderResponse.ItemResponse(
                                order.getStatus() == OrderStatus.CANCELLED ? null : item.getTaskState(),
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

        return new AdminOrderResponse(null,null,null,null,
                order.getId(),
                order.getOrderNumber(),
                order.tableNumber(),
                order.getStatus(),
                order.getTotalAmount(),
                order.getTotalPreparationWorkMinutes(),
                order.getCustomerNote(),
                order.getCreatedAt(),
                order.getStatus() == OrderStatus.READY ? order.deliveryStart() : order.getUpdatedAt(),
                null,
                null,
                null,
                null,
                null,
                null,
                chef == null ? null : chef.getId(),
                chef == null ? null : chef.getName(),
                order.getDeliveryWaiterId(),
                order.getStatus() == OrderStatus.READY ? order.deliveryStart() : null,
                order.getStatus() == OrderStatus.READY &&
                        !order.deliveryStart().isAfter(java.time.Instant.now().minusSeconds(120)),
                items
        );
    }
}
