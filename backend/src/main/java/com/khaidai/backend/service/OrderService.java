package com.khaidai.backend.service;

import com.khaidai.backend.dto.CreateOrderRequest;
import com.khaidai.backend.dto.OrderResponse;

import com.khaidai.backend.entity.OrderItem;
import com.khaidai.backend.entity.OrderItemAddon;
import com.khaidai.backend.entity.OrderStatus;
import com.khaidai.backend.entity.PaymentMethod;
import com.khaidai.backend.entity.RestaurantOrder;
import com.khaidai.backend.entity.RestaurantTable;

import com.khaidai.backend.repository.OrderRepository;
import com.khaidai.backend.repository.TableRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class OrderService {

    @org.springframework.beans.factory.annotation.Value("${KHAIDAI_PACKING_FEE:0}")
    private int fee;

    public int packing() {
        return Math.max(0,fee);
    }

    private static final BigDecimal CREDIT_THRESHOLD = new BigDecimal("1500.00");
    private static final BigDecimal RESERVATION_CREDIT = new BigDecimal("200.00");
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;
    private final OrderRepository orderRepository;
    private final TableRepository tableRepository;

    public OrderService(
            OrderRepository orderRepository,
            TableRepository tableRepository,
            org.springframework.jdbc.core.JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
        this.orderRepository = orderRepository;
        this.tableRepository = tableRepository;
    }

    // ==========================================
    // CREATE CUSTOMER ORDER
    // ==========================================

    @Transactional
    public OrderResponse createOrder(CreateOrderRequest request) {

        if (request == null) {
            throw badRequest("Order information is required.");
        }

        boolean takeaway = Boolean.TRUE.equals(request.takeaway());
        RestaurantTable table = null;

        if (takeaway) {
            if (request.reservationReference() != null &&
                    !request.reservationReference().isBlank()) {
                throw badRequest("Reservation credit applies to dine-in orders only.");
            }
        } else {

        if (request.tableToken() == null ||
                request.tableToken().isBlank()) {

            throw badRequest("Table QR token is required.");
        }

        table = tableRepository
                .resolveForService(request.tableToken())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Invalid or inactive restaurant table."
                ));

        }

        if (request.customerNote() != null &&
                request.customerNote().length() > 500) {

            throw badRequest(
                    "Customer note cannot exceed 500 characters."
            );
        }

        // Validate order items

        if (request.items() == null ||
                request.items().isEmpty()) {

            throw badRequest(
                    "An order must contain at least one item."
            );
        }

        if (request.items().size() > 50) {

            throw badRequest(
                    "An order cannot contain more than 50 item lines."
            );
        }

        RestaurantOrder order = new RestaurantOrder(
                "KD-" + UUID.randomUUID().toString().toUpperCase(),
                table,
                request.customerNote()
        );

        BigDecimal orderTotal = BigDecimal.ZERO;

        int totalPreparationWork = 0;

        // Process every order item

        for (CreateOrderRequest.ItemRequest item : request.items()) {

            // Validate food and retrieve official catalog data

            MenuCatalog.FoodItem food = validateItem(item);

            List<OrderItemAddon> addons = new ArrayList<>();

            // Validate selected add-ons

            if (item.selectedAddons() != null) {

                if (item.selectedAddons().size() > 20) {

                    throw badRequest("Too many add-ons selected.");
                }

                // Prevent duplicate add-on selections

                Set<String> selectedAddonIds = new HashSet<>();

                for (CreateOrderRequest.AddonRequest addonRequest
                        : item.selectedAddons()) {

                    if (addonRequest == null ||
                            addonRequest.id() == null ||
                            addonRequest.id().isBlank()) {

                        throw badRequest(
                                "Invalid add-on information."
                        );
                    }

                    String addonId = addonRequest.id().trim();

                    if (!selectedAddonIds.add(addonId)) {

                        throw badRequest(
                                "Duplicate add-on selection."
                        );
                    }

                    // Find add-on belonging to this particular food

                    MenuCatalog.Addon officialAddon =
                            food.addons().get(addonId);

                    if (officialAddon == null) {

                        throw badRequest(
                                "Selected add-on is not available for this food."
                        );
                    }

                    // Use official backend add-on price

                    addons.add(new OrderItemAddon(
                            officialAddon.name(),
                            normalizePrice(officialAddon.price())
                    ));
                }
            }

            // Build order item using backend-authoritative values

            OrderItem orderItem = new OrderItem(

                    food.id(),

                    food.name(),

                    item.quantity(),

                    normalizePrice(food.price()),

                    item.spiceLevel(),

                    food.preparationTimeMinutes(),

                    addons
            );

            order.addItem(orderItem);

            // Calculate actual line total

            orderTotal = orderTotal.add(
                    orderItem.getLineTotal()
            );

            // Different dishes can be prepared simultaneously

            totalPreparationWork = Math.max(
                    totalPreparationWork,
                    food.preparationTimeMinutes()
            );
        }

        BigDecimal credit = claimReservationCredit(request, table, order, orderTotal);
        order.setReservationCredit(credit);
        orderTotal = orderTotal.subtract(credit);

        if (takeaway) {
            var p = request.pickup();

            if (
                p == null ||
                p.name() == null ||
                p.name().isBlank() ||
                p.name().length() > 80 ||
                p.phone() == null ||
                !p.phone().matches("(?:[+]88)?01[3-9][0-9]{8}")
            ) {
                throw badRequest(
                    "Enter your name and Bangladesh mobile number."
                );
            }

            if (p.fee() != packing()) {
                throw badRequest(
                    "Packing fee changed. Refresh checkout."
                );
            }

            var now = java.time.Instant.now();

            int lead = (totalPreparationWork + 5) * 60;

            if (
                p.at() != null &&
                (
                    p.at().isBefore(now.plusSeconds(lead)) ||
                    p.at().isAfter(now.plusSeconds(86400))
                )
            ) {
                throw badRequest(
                    "Choose a later pickup within 24 hours."
                );
            }

            order.parcelName = p.name().trim();
            order.parcelPhone = p.phone();

            order.packingFee = packing();

            order.pickupAt = p.at() == null
                ? now.plusSeconds(lead)
                : p.at();

            order.plan(
                p.at() == null
                    ? null
                    : p.at().minusSeconds(lead)
            );

            orderTotal = orderTotal.add(
                BigDecimal.valueOf(packing())
            );
        }

        order.setTotalAmount(
                orderTotal.setScale(2, RoundingMode.HALF_UP)
        );

        order.setTotalPreparationWorkMinutes(
                totalPreparationWork
        );

        // Preserve existing behavior when paymentMethod is omitted.
        PaymentMethod paymentMethod = request.paymentMethod() == null
                ? PaymentMethod.CASH
                : request.paymentMethod();

        order.setStatus(
                paymentMethod == PaymentMethod.SSLCOMMERZ
                        ? OrderStatus.AWAITING_PAYMENT
                        : OrderStatus.PENDING
        );

        String code = takeaway ? order.issuePickup() : null;
        RestaurantOrder savedOrder = orderRepository.save(order);

        return toResponse(savedOrder, code);
    }

    // ==========================================
    // VALIDATE ITEM AND GET OFFICIAL FOOD
    // ==========================================

    static boolean qualifiesForReservationCredit(BigDecimal foodSubtotal) {
        return foodSubtotal.compareTo(CREDIT_THRESHOLD) >= 0;
    }

    private BigDecimal claimReservationCredit(CreateOrderRequest request,
            RestaurantTable table, RestaurantOrder order, BigDecimal subtotal) {
        String input = request.reservationReference();
        if (input == null || input.isBlank()) {
            return BigDecimal.ZERO;
        }
        if (!qualifiesForReservationCredit(subtotal)) {
            return BigDecimal.ZERO;
        }
        String reference = input.trim();
        String phone = request.reservationPhone();
        if (!reference.matches("KR[0-9a-f]{28}") || phone == null
                || phone.isBlank() || phone.length() > 30) {
            throw badRequest("Enter the reservation receipt reference and booking phone number.");
        }

        // Booking start/end use the application's local time, like ReservationService.
        var now = java.time.LocalDateTime.now();
        int claimed = jdbc.update("""
            update reservations
               set deposit_credit_order_number = ?
             where deposit_reference = ?
               and customer_phone = ?
               and table_id = ?
               and status = 'CONFIRMED'
               and deposit_state = 'PAID'
               and deposit_amount = ?
               and reservation_start <= ?
               and reservation_end > ?
               and deposit_credit_order_number is null
            """, order.getOrderNumber(), reference, phone.trim(), table.getId(),
                RESERVATION_CREDIT, now, now);

        if (claimed != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Credit unavailable. Check the reference, booking phone, table, reservation time and whether the deposit was already used.");
        }
        return RESERVATION_CREDIT;
    }

    private MenuCatalog.FoodItem validateItem(
            CreateOrderRequest.ItemRequest item
    ) {

        if (item == null) {

            throw badRequest("Invalid order item.");
        }

        if (item.foodId() == null) {

            throw badRequest("Invalid food ID.");
        }

        MenuCatalog.FoodItem food =
                com.khaidai.backend.controller.MenuStudio.find(jdbc,item.foodId());

        if (food == null) {

            throw badRequest("Food does not exist.");
        }

        Boolean soldOut = jdbc.queryForObject(
            "select exists(select 1 from sold_out_dishes where food_id=?)",
            Boolean.class, food.id());
        if (Boolean.TRUE.equals(soldOut)) {
            throw new com.khaidai.backend.controller.SoldOutDishAdvice.SoldOutException(food.name());
        }

        if (item.quantity() == null ||
                item.quantity() < 1 ||
                item.quantity() > 50) {

            throw badRequest(
                    "Quantity must be between 1 and 50."
            );
        }

        // Validate spice level against this food's options

        if (item.spiceLevel() == null ||
                !food.spiceOptions().contains(item.spiceLevel())) {

            throw badRequest(
                    "Invalid spice level for this food."
            );
        }

        return food;
    }

    // ==========================================
    // NORMALIZE PRICE
    // ==========================================

    private BigDecimal normalizePrice(BigDecimal price) {

        return price.setScale(2, RoundingMode.HALF_UP);
    }

    // ==========================================
    // GET CUSTOMER ORDER
    // ==========================================

    @Transactional(readOnly = true)
    public OrderResponse getOrder(String orderNumber) {

        RestaurantOrder order = orderRepository
                .findByOrderNumber(orderNumber)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Order not found."
                ));

        return toResponse(order, null);
    }

    // ==========================================
    // CONVERT ENTITY TO RESPONSE
    // ==========================================

    private OrderResponse toResponse(RestaurantOrder order, String code) {

        List<OrderResponse.ItemResponse> itemResponses =
                order.getItems().stream()

                        .map(item -> new OrderResponse.ItemResponse(
                                order.getStatus() == OrderStatus.CANCELLED ? null : item.getTaskState(),
                                "COOKING".equals(item.getTaskState())
                                    ? item.getCookStarted()
                                    : null,

                                item.getFoodId(),

                                item.getFoodName(),

                                item.getQuantity(),

                                item.getUnitPrice(),

                                item.getLineTotal(),

                                item.getSpiceLevel(),

                                item.getPreparationTimeMinutes(),

                                item.getSelectedAddons().stream()

                                        .map(addon ->
                                                new OrderResponse.AddonResponse(
                                                        addon.getName(),
                                                        addon.getPrice()
                                                )
                                        )

                                        .toList()
                        ))

                        .toList();

        return new OrderResponse(code,order.packingFee,order.pickupAt,

                order.getId(),

                order.getOrderNumber(),

                order.tableNumber(),

                order.getStatus(),

                order.getTotalAmount(),
                order.getTotalAmount().add(order.getReservationCredit()).subtract(BigDecimal.valueOf(order.packingFee==null?0:order.packingFee)),
                order.getReservationCredit(),

                order.getTotalPreparationWorkMinutes(),

                order.getCreatedAt(),

                itemResponses
        );
    }

    // ==========================================
    // BAD REQUEST
    // ==========================================

    private ResponseStatusException badRequest(String message) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }
}
