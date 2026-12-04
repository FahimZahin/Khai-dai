
package com.khaidai.backend.service;

import com.khaidai.backend.dto.TableQrAdminResponse;
import com.khaidai.backend.repository.TableRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

@Service
public class TableAdminService {

    private final TableRepository tableRepository;
    private final com.khaidai.backend.repository.ReservationRepository reservations;

    public record Capacity(int tableNumber, Integer seats) {}

    @Value("${khaidai.admin.api-key:}")
    private String configuredAdminKey;

    public TableAdminService(TableRepository tableRepository,
            com.khaidai.backend.repository.ReservationRepository reservations) {
        this.reservations = reservations;
        this.tableRepository = tableRepository;
    }

    public List<TableQrAdminResponse> getAllQrCodes(
            String providedAdminKey
    ) {

        validateAdminKey(providedAdminKey);

        return tableRepository
                .findAllByOrderByTableNumberAsc()
                .stream()
                .map(table -> new TableQrAdminResponse(
                        table.getId(),
                        table.getTableNumber(),
                        table.getQrToken(),
                        table.isActive()
                ))
                .toList();
    }

    public List<Capacity> capacities(String key) {
        validateAdminKey(key);
        return tableRepository.findAllByActiveTrueOrderByTableNumberAsc().stream()
            .map(t -> new Capacity(t.getTableNumber(), t.getSeatCapacity())).toList();
    }

    @org.springframework.transaction.annotation.Transactional
    public Capacity setCapacity(int number, Integer seats, String key) {
        validateAdminKey(key);
        if (seats == null || seats < 1 || seats > 20) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter 1 to 20 seats.");
        }
        var table = tableRepository.findActiveByTableNumberForUpdate(number)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Active table not found."));
        var blocking = List.of(com.khaidai.backend.entity.ReservationStatus.PENDING,
            com.khaidai.backend.entity.ReservationStatus.CONFIRMED);
        if (reservations.countTooLargeForCapacity(table.getId(), blocking,
                java.time.LocalDateTime.now(), seats) > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "An active or upcoming booking needs more seats.");
        }
        table.setSeatCapacity(seats);
        return new Capacity(number, seats);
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
                        configuredAdminKey.getBytes(
                                StandardCharsets.UTF_8
                        ),
                        providedAdminKey.getBytes(
                                StandardCharsets.UTF_8
                        )
                )) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid admin API key."
            );
        }
    }
}
