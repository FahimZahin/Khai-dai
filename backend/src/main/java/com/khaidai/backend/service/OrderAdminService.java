package com.khaidai.backend.service;
import com.khaidai.backend.entity.KitchenStation;

import com.khaidai.backend.dto.AdminOrderResponse;
import com.khaidai.backend.entity.OrderStatus;
import com.khaidai.backend.entity.Payment;
import com.khaidai.backend.entity.PaymentMethod;
import com.khaidai.backend.entity.PaymentStatus;
import com.khaidai.backend.entity.RestaurantOrder;
import com.khaidai.backend.entity.StaffMember;
import com.khaidai.backend.entity.StaffRole;
import com.khaidai.backend.repository.StaffRepository;
import com.khaidai.backend.repository.OrderRepository;
import com.khaidai.backend.repository.PaymentRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class OrderAdminService {

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final OrderInventoryService orderInventoryService;
    private final StaffRepository staffRepository;
    private final ChefAuthService chefAuthService;

    private final com.khaidai.backend.repository.FoodStationAssignmentRepository routes;

    @Value("${khaidai.admin.api-key:}")
    private String configuredAdminKey;

    public OrderAdminService(
            OrderRepository orderRepository,
            PaymentRepository paymentRepository,
            OrderInventoryService orderInventoryService,
            StaffRepository staffRepository,
            ChefAuthService chefAuthService,
            com.khaidai.backend.repository.FoodStationAssignmentRepository routes
    ) {
        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
        this.orderInventoryService = orderInventoryService;
        this.staffRepository = staffRepository;
        this.routes = routes;
        this.chefAuthService = chefAuthService;
    }

    @Transactional(readOnly = true)
    public List<AdminOrderResponse> getAllOrders(String adminKey) {

        validateAdminKey(adminKey);

        return orderRepository
                .findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public AdminOrderResponse updateOrderStatus(
            String number,
            String status,
            String key
    ) {
        return updateOrderStatus(number,status,key,null);
    }

    @Transactional
    public AdminOrderResponse updateOrderStatus(
            String orderNumber,
            String requestedStatus,
            String adminKey, String pickupCode
    ) {

        validateAdminKey(adminKey);

        if (requestedStatus == null || requestedStatus.isBlank()) {
            throw badRequest("Order status is required.");
        }

        OrderStatus newStatus;

        try {
            newStatus = OrderStatus.valueOf(
                    requestedStatus.trim().toUpperCase(Locale.ROOT)
            );
        } catch (IllegalArgumentException exception) {
            throw badRequest("Invalid order status.");
        }

        RestaurantOrder order = findOrder(orderNumber);
        if (order.isTakeaway() && newStatus == OrderStatus.SERVED) {
            if (order.getStatus() != OrderStatus.READY ||
                    order.getItems().stream()
                        .anyMatch(i -> !"READY".equals(i.getTaskState()))) {
                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Wait for every dish."
                );
            }

            var payments = paymentRepository
                .findAllByOrder_IdOrderByCreatedAtDesc(order.getId());

            if (payments.isEmpty() ||
                    payments.get(0).getStatus() != PaymentStatus.PAID) {
                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Collect payment first."
                );
            }

            if (!order.matchesPickup(pickupCode)) {
                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Incorrect pickup code."
                );
            }

            order.getItems().forEach(i -> i.collectParcel());
            order.setStatus(OrderStatus.SERVED);

            return toResponse(orderRepository.save(order));
        }

        if (order.usesStations() && newStatus != OrderStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Use station tasks for this order.");
        }
        if (!isValidTransition(order.getStatus(), newStatus)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Cannot change order status from "
                            + order.getStatus() + " to " + newStatus + "."
            );
        }

        if (newStatus == OrderStatus.ACCEPTED) {
            orderInventoryService.validateAvailability(order);
            var stations = routes.findAll().stream().collect(java.util.stream.Collectors.toMap(
                r -> r.getFoodId(), r -> r.getStation()));
            for (var item : order.getItems()) {
                item.route(stations.getOrDefault(item.getFoodId(), KitchenStation.HOT_KITCHEN));
            }
            order.setAssignedChef(null);
        } else if (newStatus == OrderStatus.PREPARING) {
            if (order.getAssignedChef() == null ||
                    !order.getAssignedChef().isActive() ||
                    order.getAssignedChef().getRole() != StaffRole.CHEF) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Assign an active chef before starting preparation."
                );
            }

            orderInventoryService.deductForOrder(order);
        } else if (newStatus == OrderStatus.CANCELLED) {
            if (order.getItems().stream().anyMatch(i -> "SERVED".equals(i.getTaskState()))) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Some dishes have already been served.");
            }
            orderInventoryService.restoreForOrder(order);
        }

        order.setStatus(newStatus);

        RestaurantOrder savedOrder = orderRepository.save(order);

        return toResponse(savedOrder);
    }

    @Transactional
    public AdminOrderResponse assignChef(
            String orderNumber,
            Long chefId,
            String adminKey
    ) {
        validateAdminKey(adminKey);

        RestaurantOrder order = findOrder(orderNumber);

        if (order.usesStations()) throw new ResponseStatusException(HttpStatus.CONFLICT, "Use station dispatch.");
        if (order.getStatus() != OrderStatus.ACCEPTED &&
                order.getStatus() != OrderStatus.PREPARING) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Chef assignment is only allowed for accepted or preparing orders."
            );
        }

        if (chefId == null) {
            if (order.getStatus() == OrderStatus.PREPARING) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Cannot remove the chef while preparation is in progress."
                );
            }

            order.setAssignedChef(null);
        } else {
            StaffMember chef = staffRepository.findById(chefId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND,
                            "Chef not found."
                    ));

            if (chef.getRole() != StaffRole.CHEF || !chef.isActive()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Select an active chef."
                );
            }

            order.setAssignedChef(chef);
        }

        return toResponse(orderRepository.save(order));
    }

    // ==========================================
    // MARK CASH PAYMENT AS PAID
    // ==========================================

    @Transactional
    public AdminOrderResponse markCashPaymentAsPaid(
            String orderNumber,
            String adminKey
    ) {

        validateAdminKey(adminKey);

        RestaurantOrder order = findOrder(orderNumber);

        if(order.cashierCode!=null) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Use Cashier for this bill"
            );
        }

        if (order.getStatus() == OrderStatus.AWAITING_PAYMENT) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This order is awaiting online payment."
            );
        }

        List<Payment> existingPayments =
                paymentRepository.findAllByOrder_IdOrderByCreatedAtDesc(
                        order.getId()
                );

        Payment latest = existingPayments.isEmpty()
                ? null
                : existingPayments.get(0);

        if (latest != null &&
                latest.getStatus() == PaymentStatus.PAID) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This order is already marked as paid."
            );
        }

        if (latest != null &&
                latest.getPaymentMethod() == PaymentMethod.SSLCOMMERZ &&
                latest.getStatus() == PaymentStatus.PENDING) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An online payment is still pending."
            );
        }

        Payment cashPayment = new Payment();

        cashPayment.setOrder(order);

        cashPayment.setTransactionId(
                "CASH-" + UUID.randomUUID()
                        .toString()
                        .replace("-", "")
                        .substring(0, 24)
                        .toUpperCase(Locale.ROOT)
        );

        cashPayment.setPaymentMethod(PaymentMethod.CASH);
        cashPayment.setStatus(PaymentStatus.PAID);
        cashPayment.setAmount(order.getTotalAmount());
        cashPayment.setCurrency("BDT");

        paymentRepository.saveAndFlush(cashPayment);

        return toResponse(order);
    }

    // ==========================================
    // CHEF-ONLY ORDER OPERATIONS
    // ==========================================

    @Transactional(readOnly = true)
    public List<AdminOrderResponse> getChefOrders(String authorization) {

        var chef = chefAuthService.authenticate(authorization);

        return orderRepository
                .findAllByAssignedChef_IdOrderByCreatedAtDesc(chef.chefId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public AdminOrderResponse updateChefOrderStatus(
            String orderNumber,
            String requestedStatus,
            String authorization
    ) {

        var chef = chefAuthService.authenticate(authorization);

        if (requestedStatus == null || requestedStatus.isBlank()) {
            throw badRequest("Order status is required.");
        }

        OrderStatus newStatus;

        try {
            newStatus = OrderStatus.valueOf(
                    requestedStatus.trim().toUpperCase(Locale.ROOT)
            );
        } catch (IllegalArgumentException exception) {
            throw badRequest("Invalid order status.");
        }

        // Chefs can only start preparation or mark their own orders ready.
        if (newStatus != OrderStatus.PREPARING &&
                newStatus != OrderStatus.READY) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Chefs can only start preparation or mark orders ready."
            );
        }

        RestaurantOrder order = findOrder(orderNumber);

        if (order.getAssignedChef() == null ||
                !order.getAssignedChef().getId().equals(chef.chefId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "This order is not assigned to your account."
            );
        }

        if (order.usesStations() && newStatus != OrderStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Use station tasks for this order.");
        }
        if (!isValidTransition(order.getStatus(), newStatus)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Cannot change order status from "
                            + order.getStatus() + " to " + newStatus + "."
            );
        }

        if (newStatus == OrderStatus.PREPARING) {
            if (!order.getAssignedChef().isActive() ||
                    order.getAssignedChef().getRole() != StaffRole.CHEF) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Your chef account is not active."
                );
            }

            orderInventoryService.deductForOrder(order);
        }

        order.setStatus(newStatus);

        return toResponse(orderRepository.save(order));
    }

    // ==========================================
    private RestaurantOrder findOrder(String orderNumber) {

        return orderRepository
                .findByOrderNumberForUpdate(orderNumber)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Order not found."
                ));
    }

    private boolean isValidTransition(
            OrderStatus current,
            OrderStatus next
    ) {

        return switch (current) {

            case PENDING ->
                    next == OrderStatus.ACCEPTED ||
                    next == OrderStatus.REJECTED ||
                    next == OrderStatus.CANCELLED;

            case ACCEPTED ->
                    next == OrderStatus.PREPARING ||
                    next == OrderStatus.CANCELLED;

            case PREPARING ->
                    next == OrderStatus.READY ||
                    next == OrderStatus.CANCELLED;

            case READY ->
                    next == OrderStatus.SERVED;

            default -> false;
        };
    }

    private void validateAdminKey(String providedAdminKey) {

        if (configuredAdminKey == null ||
                configuredAdminKey.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Admin API key is not configured."
            );
        }

        if (providedAdminKey == null ||
                !MessageDigest.isEqual(
                        configuredAdminKey.getBytes(StandardCharsets.UTF_8),
                        providedAdminKey.getBytes(StandardCharsets.UTF_8)
                )) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid admin API key."
            );
        }
    }

    // ==========================================
    // MAP ORDER AND LATEST PAYMENT
    // ==========================================

    private AdminOrderResponse toResponse(RestaurantOrder order) {

        List<Payment> payments =
                paymentRepository.findAllByOrder_IdOrderByCreatedAtDesc(
                        order.getId()
                );

        Payment latest = payments.isEmpty()
                ? null
                : payments.get(0);

        String paymentMethod = latest != null
                ? latest.getPaymentMethod().name()
                : order.getStatus() == OrderStatus.AWAITING_PAYMENT
                    ? "SSLCOMMERZ"
                    : "CASH";

        String paymentStatus = latest == null && order.cashierCode!=null ? "AT_CASHIER" : latest != null
                ? latest.getStatus().name()
                : "CASH".equals(paymentMethod)
                    ? "CASH_DUE"
                    : "PENDING";

        List<AdminOrderResponse.ItemResponse> items =
                order.getItems()
                        .stream()
                        .map(item ->
                                new AdminOrderResponse.ItemResponse(
                                order.getStatus() == OrderStatus.CANCELLED ? null : item.getTaskState(),
                                        item.getFoodId(),
                                        item.getFoodName(),
                                        item.getQuantity(),
                                        item.getUnitPrice(),
                                        item.getLineTotal(),
                                        item.getSpiceLevel(),
                                        item.getPreparationTimeMinutes(),
                                        item.getSelectedAddons()
                                                .stream()
                                                .map(addon ->
                                                        new AdminOrderResponse.AddonResponse(
                                                                addon.getName(),
                                                                addon.getPrice()
                                                        )
                                                )
                                                .toList()
                                )
                        )
                        .toList();

        return new AdminOrderResponse(
                order.parcelName,
                order.parcelPhone,
                order.packingFee,
                order.pickupAt,
                order.getId(),
                order.getOrderNumber(),
                order.tableNumber(),
                order.getStatus(),
                order.getTotalAmount(),
                order.getTotalPreparationWorkMinutes(),
                order.getCustomerNote(),
                order.getCreatedAt(),
                order.getUpdatedAt(),

                paymentMethod,
                paymentStatus,
                latest != null ? latest.getTransactionId() : null,
                latest != null ? latest.getAmount() : null,
                latest != null ? latest.getCurrency() : "BDT",
                latest != null ? latest.getPaidAt() : null,

                order.getAssignedChef() != null
                        ? order.getAssignedChef().getId() : null,
                order.getAssignedChef() != null
                        ? order.getAssignedChef().getName() : null,

                order.getDeliveryWaiterId(),
                order.getStatus() == OrderStatus.READY ? order.deliveryStart() : null,
                !order.isTakeaway() && order.getStatus() == OrderStatus.READY &&
                        !order.deliveryStart().isAfter(java.time.Instant.now().minusSeconds(120)),
                items
        );
    }

    private ResponseStatusException badRequest(String message) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }
}
