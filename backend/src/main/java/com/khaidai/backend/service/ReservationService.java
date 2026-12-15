package com.khaidai.backend.service;

import com.khaidai.backend.dto.ReservationRequests;
import com.khaidai.backend.dto.ReservationResponse;
import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.ReservationRepository;
import com.khaidai.backend.repository.TableRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class ReservationService {

    private static final List<ReservationStatus> BLOCKING_STATUSES =
        List.of(ReservationStatus.PENDING, ReservationStatus.CONFIRMED);

    private final ReservationRepository reservationRepository;
    private final TableRepository tableRepository;

    @Value("${khaidai.admin.api-key:}")
    private String configuredAdminKey;

    public ReservationService(
        ReservationRepository reservationRepository,
        TableRepository tableRepository
    ) {
        this.reservationRepository = reservationRepository;
        this.tableRepository = tableRepository;
    }

    @Transactional
    public ReservationResponse create(
        ReservationRequests.CreateReservationRequest request, String reference
    ) {
        validateRequest(request);

        RestaurantTable table = tableRepository
            .findActiveByTableNumberForUpdate(request.tableNumber())
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Active restaurant table not found."
            ));

        LocalDateTime start = request.reservationStart();
        LocalDateTime end = start.plusMinutes(request.durationMinutes());

        requireCapacity(table, request.partySize());
        if (reservationRepository.countOverlapping(
            table.getId(), start, end, BLOCKING_STATUSES
        ) > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "This table is already reserved during the selected time."
            );
        }

        Reservation reservation = new Reservation();
        reservation.setRestaurantTable(table);
        reservation.setCustomerName(request.customerName().trim());
        reservation.setCustomerPhone(request.customerPhone().trim());
        reservation.setCustomerEmail(
            request.customerEmail() == null ||
            request.customerEmail().isBlank()
                ? null : request.customerEmail().trim()
        );
        reservation.setPartySize(request.partySize());
        reservation.setReservationStart(start);
        reservation.setReservationEnd(end);
        reservation.setDurationMinutes(request.durationMinutes());
        reservation.setSpecialRequest(
            request.specialRequest() == null ||
            request.specialRequest().isBlank()
                ? null : request.specialRequest().trim()
        );
        reservation.startDeposit(reference, java.time.Instant.now().plusSeconds(15 * 60));
        reservation.setStatus(ReservationStatus.PENDING);

        return ReservationResponse.from(
            reservationRepository.save(reservation)
        );
    }

    @Transactional(readOnly = true)
    public List<Integer> getAvailableTables(
        LocalDateTime start,
        Integer durationMinutes, int partySize
    ) {
        if (partySize < 1 || partySize > 20) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Party size must be 1 to 20.");
        }
        if (start == null || !start.isAfter(LocalDateTime.now())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Select a future reservation time."
            );
        }

        validateDuration(durationMinutes);

        LocalDateTime end = start.plusMinutes(durationMinutes);

        return tableRepository.findAllByActiveTrueOrderByTableNumberAsc()
            .stream()
            .filter(table -> table.fitsParty(partySize))
            .filter(table -> reservationRepository.countOverlapping(
                table.getId(), start, end, BLOCKING_STATUSES
            ) == 0)
            .map(RestaurantTable::getTableNumber)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getAll(String adminKey) {
        validateAdminKey(adminKey);
        return reservationRepository.findAllByOrderByCreatedAtDescIdDesc()
            .stream()
            .map(ReservationResponse::from)
            .toList();
    }

    @Transactional
    public ReservationResponse updateStatus(
        Long id,
        ReservationRequests.UpdateStatusRequest request,
        String adminKey
    ) {
        validateAdminKey(adminKey);

        if (request == null || request.status() == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Reservation status is required."
            );
        }

        Reservation reservation = reservationRepository.findForUpdate(id)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Reservation not found."
            ));

        requireSettledDeposit(reservation);
        ReservationStatus current = reservation.getStatus();
        ReservationStatus next = request.status();
        if (next == ReservationStatus.NO_SHOW && reservation.getCheckedInAt() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "This guest has already checked in.");
        }

        if (current == next) {
            return ReservationResponse.from(reservation);
        }

        boolean allowed =
            (current == ReservationStatus.PENDING &&
                (next == ReservationStatus.CONFIRMED ||
                 next == ReservationStatus.CANCELLED))
            ||
            (current == ReservationStatus.CONFIRMED &&
                (next == ReservationStatus.CANCELLED ||
                 next == ReservationStatus.COMPLETED ||
                 next == ReservationStatus.NO_SHOW));

        if (!allowed) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "This reservation status transition is not allowed."
            );
        }

        if (next == ReservationStatus.CONFIRMED) {
            RestaurantTable table = tableRepository
                .findActiveByTableNumberForUpdate(
                    reservation.getRestaurantTable().getTableNumber()
                )
                .orElseThrow(() -> new ResponseStatusException(
                    HttpStatus.CONFLICT, "The reserved table is inactive."
                ));

            if (reservationRepository.countOverlappingExcept(
                table.getId(),
                id,
                reservation.getReservationStart(),
                reservation.getReservationEnd(),
                BLOCKING_STATUSES
            ) > 0) {
                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Another reservation now occupies this time slot."
                );
            }
        }

        if (next == ReservationStatus.COMPLETED &&
                reservation.getCheckedInAt() != null) {

            var table = reservation.getRestaurantTable();

            tableRepository.findActiveByTableNumberForUpdate(
                table.getTableNumber()
            ).ifPresent(t ->
                tableRepository.queueCleaning(
                    t.getId(),
                    java.util.UUID.randomUUID().toString()
                )
            );
        }

        reservation.setStatus(next);

        return ReservationResponse.from(
            reservationRepository.save(reservation)
        );
    }


    @Transactional
    public ReservationResponse reschedule(
        Long id,
        ReservationRequests.RescheduleReservationRequest request,
        String adminKey
    ) {
        validateAdminKey(adminKey);

        if (request == null ||
            request.tableNumber() == null ||
            request.reservationStart() == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Rescheduling details are required."
            );
        }

        if (!request.reservationStart().isAfter(LocalDateTime.now())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Select a future reservation time."
            );
        }

        validateDuration(request.durationMinutes());

        Reservation reservation = reservationRepository.findForUpdate(id)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Reservation not found."
            ));

        requireSettledDeposit(reservation);
        if (reservation.getStatus() != ReservationStatus.PENDING &&
            reservation.getStatus() != ReservationStatus.CONFIRMED) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Only pending or confirmed reservations can be rescheduled."
            );
        }

        RestaurantTable table = tableRepository
            .findActiveByTableNumberForUpdate(request.tableNumber())
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Active restaurant table not found."
            ));

        LocalDateTime start = request.reservationStart();
        LocalDateTime end = start.plusMinutes(request.durationMinutes());

        requireCapacity(table, reservation.getPartySize());
        long conflicts = reservationRepository.countOverlappingExcept(
            table.getId(),
            id,
            start,
            end,
            BLOCKING_STATUSES
        );

        if (conflicts > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "This table is already reserved during the selected time."
            );
        }

        reservation.setRestaurantTable(table);
        reservation.setReservationStart(start);
        reservation.setReservationEnd(end);
        reservation.setDurationMinutes(request.durationMinutes());

        return ReservationResponse.from(
            reservationRepository.save(reservation)
        );
    }
    private void validateRequest(
        ReservationRequests.CreateReservationRequest request
    ) {
        if (request == null || request.reservationStart() == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Reservation details are required."
            );
        }

        if (!request.reservationStart().isAfter(LocalDateTime.now())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Reservation must be in the future."
            );
        }

        validateDuration(request.durationMinutes());

        if (request.customerEmail() != null &&
            !request.customerEmail().isBlank() &&
            !request.customerEmail().matches(
                "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
            )) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid customer email."
            );
        }
    }

    private void requireCapacity(RestaurantTable table, int guests) {
        if (!table.fitsParty(guests)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Table " + table.getTableNumber() + " seats only " + table.getSeatCapacity() + " guests.");
        }
    }

    private void validateDuration(Integer duration) {
        if (duration == null || duration < 30 || duration > 240) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Reservation duration must be between 30 and 240 minutes."
            );
        }
    }

    @Transactional
    public ReservationResponse checkIn(Long id, String adminKey) {
        validateAdminKey(adminKey);
        Reservation booking = reservationRepository.findForUpdate(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reservation not found."));

        return recordArrival(booking);
    }

    @Transactional
    public void checkInGuest(String reference) {
        if (reference == null || !reference.matches("KR[0-9a-f]{28}")) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Reservation receipt not found.");
        }
        Reservation booking = reservationRepository.findByReceiptForUpdate(reference)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reservation receipt not found."));

        if (!"PAID".equals(booking.getDepositState()) ||
                booking.getStatus() != ReservationStatus.CONFIRMED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Guest check-in requires a paid, confirmed reservation.");
        }
        recordArrival(booking);
    }

    private ReservationResponse recordArrival(Reservation booking) {
        // A retried check-in always returns its original arrival time.
        if (booking.getCheckedInAt() != null) {
            return ReservationResponse.from(booking);
        }
        if (booking.getStatus() != ReservationStatus.CONFIRMED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Only a confirmed reservation can be checked in.");
        }
        requireSettledDeposit(booking);
        var now = java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MILLIS);
        var today = now.atZone(java.time.ZoneId.of("Asia/Dhaka")).toLocalDate();
        if (!booking.getReservationStart().toLocalDate().equals(today)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Check in on the restaurant-local date of the reservation.");
        }
        var table = tableRepository.findActiveByTableNumberForUpdate(
            booking.getRestaurantTable().getTableNumber()
        ).orElseThrow(() ->
            new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Table inactive."
            )
        );

        if (tableRepository.cleaningCount(table.getId()) > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Table cleaning is pending."
            );
        }

        if (tableRepository.walkCount(table.getId()) > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Walk-in still seated."
            );
        }

        booking.recordCheckIn(now);
        return ReservationResponse.from(booking);
    }

    private void requireSettledDeposit(Reservation reservation) {
        String state = reservation.getDepositState();
        if (state != null && !"PAID".equals(state)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Only bookings with a verified deposit can be managed.");
        }
    }

    private void validateAdminKey(String provided) {
        if (configuredAdminKey == null || configuredAdminKey.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Admin API key is not configured."
            );
        }

        if (provided == null || !MessageDigest.isEqual(
            configuredAdminKey.getBytes(StandardCharsets.UTF_8),
            provided.getBytes(StandardCharsets.UTF_8)
        )) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid admin API key."
            );
        }
    }
}
