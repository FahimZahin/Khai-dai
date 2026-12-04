package com.khaidai.backend.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record AdminAnalyticsResponse(

        LocalDate fromDate,
        LocalDate toDate,

        BigDecimal totalRevenue,

        long totalOrders,
        long paidOrders,

        BigDecimal averageOrderValue,

        BigDecimal cashRevenue,
        BigDecimal onlineRevenue,

        long cashPayments,
        long onlinePayments,

        List<DailyRevenue> dailyRevenue,
        List<TopSellingItem> topSellingItems,
        List<OrderStatusCount> orderStatusCounts,
        long totalReservations,
        long totalGuests,
        List<DailyReservation> dailyReservations,
        List<ReservationStatusCount> reservationStatusCounts,
        List<HourlyArrival> hourlyArrivals

) {
    public record HourlyArrival(int hour, long groups, long guests) {}

    public record DailyReservation(
        LocalDate date,
        long reservationCount,
        long guestCount
    ) {}

    public record ReservationStatusCount(
        String status,
        long count
    ) {}

    public record DailyRevenue(
            LocalDate date,
            BigDecimal revenue
    ) {
    }

    public record TopSellingItem(
            Integer foodId,
            String foodName,
            long quantitySold,
            BigDecimal sales
    ) {
    }

    public record OrderStatusCount(
            String status,
            long count
    ) {
    }
}