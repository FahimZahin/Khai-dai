package com.khaidai.backend.service;

import com.khaidai.backend.dto.AdminAnalyticsResponse.HourlyArrival;
import com.khaidai.backend.entity.Reservation;
import com.khaidai.backend.entity.ReservationStatus;
import java.util.List;
import java.util.stream.IntStream;

final class HourlyArrivals {
    private HourlyArrivals() {}

    static List<HourlyArrival> summarize(List<Reservation> reservations) {
        long[] groups = new long[24];
        long[] guests = new long[24];

        for (Reservation booking : reservations) {
            var status = booking.getStatus();
            if (status != ReservationStatus.CONFIRMED && status != ReservationStatus.COMPLETED) {
                continue;
            }
            int hour = booking.getReservationStart().getHour();
            groups[hour]++;
            guests[hour] += booking.getPartySize();
        }

        return IntStream.range(0, 24)
            .mapToObj(hour -> new HourlyArrival(hour, groups[hour], guests[hour]))
            .toList();
    }
}