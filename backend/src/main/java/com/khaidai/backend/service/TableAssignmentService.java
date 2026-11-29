package com.khaidai.backend.service;

import com.khaidai.backend.dto.StaffRequests;
import com.khaidai.backend.dto.TableAssignmentResponse;
import com.khaidai.backend.entity.RestaurantTable;
import com.khaidai.backend.entity.StaffMember;
import com.khaidai.backend.entity.StaffRole;
import com.khaidai.backend.repository.StaffRepository;
import com.khaidai.backend.repository.TableRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

@Service
public class TableAssignmentService {

    private final TableRepository tableRepository;
    private final StaffRepository staffRepository;

    @Value("${khaidai.admin.api-key:}")
    private String configuredAdminKey;

    public TableAssignmentService(
            TableRepository tableRepository,
            StaffRepository staffRepository
    ) {
        this.tableRepository = tableRepository;
        this.staffRepository = staffRepository;
    }

    @Transactional(readOnly = true)
    public List<TableAssignmentResponse> getAssignments(String adminKey) {
        validateAdminKey(adminKey);
        return tableRepository.findAllByOrderByTableNumberAsc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public TableAssignmentResponse assignWaiter(
            Integer tableNumber,
            StaffRequests.AssignWaiterRequest request,
            String adminKey
    ) {
        validateAdminKey(adminKey);

        RestaurantTable table = tableRepository.findByTableNumber(tableNumber)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Restaurant table not found."
                ));

        if (request == null || request.waiterId() == null) {
            table.setAssignedWaiter(null);
            return toResponse(tableRepository.save(table));
        }

        StaffMember waiter = staffRepository.findById(request.waiterId())
                .filter(StaffMember::isActive)
                .filter(member -> member.getRole() == StaffRole.WAITER)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Select an active waiter. The selected staff member may not be a waiter."
                ));

        table.setAssignedWaiter(waiter);
        return toResponse(tableRepository.save(table));
    }

    private TableAssignmentResponse toResponse(RestaurantTable table) {
        StaffMember waiter = table.getAssignedWaiter();
        return new TableAssignmentResponse(
                table.getId(),
                table.getTableNumber(),
                table.isActive(),
                waiter == null ? null : waiter.getId(),
                waiter == null ? null : waiter.getName()
        );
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
                    HttpStatus.UNAUTHORIZED,
                    "Invalid admin API key."
            );
        }
    }
}