package com.khaidai.backend.service;

import com.khaidai.backend.dto.SalesAnalyticsResponse;
import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.OrderRepository;
import com.khaidai.backend.repository.PaymentRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class AnalyticsService {

    private static final ZoneId ZONE =
            ZoneId.of("Asia/Dhaka");

    private static final BigDecimal ZERO =
            new BigDecimal("0.00");

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;

    @Value("${khaidai.admin.api-key:}")
    private String configuredAdminKey;

    public AnalyticsService(
            OrderRepository orderRepository,
            PaymentRepository paymentRepository
    ) {
        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
    }

    @Transactional(readOnly = true)
    public SalesAnalyticsResponse getAnalytics(
            LocalDate from,
            LocalDate to,
            String adminKey
    ) {

        validateAdminKey(adminKey);
        validateDates(from, to);

        Instant fromInstant = from
                .atStartOfDay(ZONE)
                .toInstant();

        Instant toExclusive = to
                .plusDays(1)
                .atStartOfDay(ZONE)
                .toInstant();

        List<RestaurantOrder> orders =
                orderRepository
                        .findAllByCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByCreatedAtAsc(
                                fromInstant,
                                toExclusive
                        );

        List<Payment> payments =
                paymentRepository
                        .findAllByStatusAndPaidAtGreaterThanEqualAndPaidAtLessThanOrderByPaidAtAsc(
                                PaymentStatus.PAID,
                                fromInstant,
                                toExclusive
                        );

        // Only confirmed BDT payments count as revenue.
        List<Payment> validPayments = payments.stream()
                .filter(p -> "BDT".equalsIgnoreCase(p.getCurrency()))
                .toList();

        BigDecimal totalRevenue = ZERO;
        BigDecimal cashRevenue = ZERO;
        BigDecimal onlineRevenue = ZERO;

        long cashPayments = 0;
        long onlinePayments = 0;

        Map<LocalDate, BigDecimal> daily = new LinkedHashMap<>();

        for (LocalDate date = from;
             !date.isAfter(to);
             date = date.plusDays(1)) {
            daily.put(date, ZERO);
        }

        Set<Long> paidOrderIds = new HashSet<>();

        for (Payment payment : validPayments) {

            BigDecimal amount = payment.getAmount();

            if (amount == null || amount.signum() < 0) {
                continue;
            }

            totalRevenue = totalRevenue.add(amount);

            LocalDate paidDate = payment.getPaidAt()
                    .atZone(ZONE)
                    .toLocalDate();

            daily.merge(paidDate, amount, BigDecimal::add);

            if (payment.getPaymentMethod() == PaymentMethod.CASH) {
                cashRevenue = cashRevenue.add(amount);
                cashPayments++;
            } else if (payment.getPaymentMethod() == PaymentMethod.SSLCOMMERZ) {
                onlineRevenue = onlineRevenue.add(amount);
                onlinePayments++;
            }

            paidOrderIds.add(payment.getOrder().getId());
        }

        // Count each paid order only once when aggregating dishes.
        Map<Integer, ItemAccumulator> itemSales =
                new HashMap<>();

        Set<Long> processedOrders = new HashSet<>();

        for (Payment payment : validPayments) {

            RestaurantOrder order = payment.getOrder();

            if (!paidOrderIds.contains(order.getId()) ||
                    !processedOrders.add(order.getId())) {
                continue;
            }

            for (OrderItem item : order.getItems()) {

                Integer foodId = item.getFoodId();

                ItemAccumulator accumulator =
                        itemSales.computeIfAbsent(
                                foodId,
                                id -> new ItemAccumulator(
                                        item.getFoodName()
                                )
                        );

                accumulator.quantity += item.getQuantity();

                if (item.getLineTotal() != null) {
                    accumulator.sales =
                            accumulator.sales.add(item.getLineTotal());
                }
            }
        }

        List<SalesAnalyticsResponse.TopSellingItem> topItems =
                itemSales.entrySet()
                        .stream()
                        .map(entry ->
                                new SalesAnalyticsResponse.TopSellingItem(
                                        entry.getKey(),
                                        entry.getValue().name,
                                        entry.getValue().quantity,
                                        money(entry.getValue().sales)
                                )
                        )
                        .sorted(
                                Comparator.comparingLong(
                                        SalesAnalyticsResponse.TopSellingItem::quantitySold
                                ).reversed()
                        )
                        .limit(10)
                        .toList();

        // Include every order status, even when its count is zero.
        Map<OrderStatus, Long> statusCounts =
                new EnumMap<>(OrderStatus.class);

        for (OrderStatus status : OrderStatus.values()) {
            statusCounts.put(status, 0L);
        }

        for (RestaurantOrder order : orders) {
            statusCounts.merge(
                    order.getStatus(),
                    1L,
                    Long::sum
            );
        }

        List<SalesAnalyticsResponse.OrderStatusCount> statuses =
                statusCounts.entrySet()
                        .stream()
                        .map(entry ->
                                new SalesAnalyticsResponse.OrderStatusCount(
                                        entry.getKey().name(),
                                        entry.getValue()
                                )
                        )
                        .toList();

        BigDecimal averageOrderValue =
                paidOrderIds.isEmpty()
                        ? ZERO
                        : totalRevenue.divide(
                                BigDecimal.valueOf(paidOrderIds.size()),
                                2,
                                RoundingMode.HALF_UP
                        );

        List<SalesAnalyticsResponse.DailyRevenue> dailyRevenue =
                daily.entrySet()
                        .stream()
                        .map(entry ->
                                new SalesAnalyticsResponse.DailyRevenue(
                                        entry.getKey(),
                                        money(entry.getValue())
                                )
                        )
                        .toList();

        return new SalesAnalyticsResponse(
                from,
                to,
                money(totalRevenue),
                orders.size(),
                paidOrderIds.size(),
                money(averageOrderValue),
                money(cashRevenue),
                money(onlineRevenue),
                cashPayments,
                onlinePayments,
                dailyRevenue,
                topItems,
                statuses
        );
    }

    private void validateDates(LocalDate from, LocalDate to) {

        if (from == null || to == null || from.isAfter(to)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "A valid from and to date are required."
            );
        }

        long days = ChronoUnit.DAYS.between(from, to) + 1;

        if (days > 90) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Maximum analytics date range is 90 days."
            );
        }
    }

    private void validateAdminKey(String provided) {

        if (configuredAdminKey == null ||
                configuredAdminKey.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Admin API key is not configured."
            );
        }

        if (provided == null ||
                !MessageDigest.isEqual(
                        configuredAdminKey.getBytes(StandardCharsets.UTF_8),
                        provided.getBytes(StandardCharsets.UTF_8)
                )) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid admin API key."
            );
        }
    }

    private BigDecimal money(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    private static class ItemAccumulator {
        private final String name;
        private long quantity;
        private BigDecimal sales = ZERO;

        private ItemAccumulator(String name) {
            this.name = name;
        }
    }
}