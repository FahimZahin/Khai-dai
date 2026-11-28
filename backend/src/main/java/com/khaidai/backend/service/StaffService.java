package com.khaidai.backend.service;

import com.khaidai.backend.dto.StaffRequests;
import com.khaidai.backend.dto.StaffResponse;
import com.khaidai.backend.entity.OrderStatus;
import com.khaidai.backend.entity.StaffMember;
import com.khaidai.backend.entity.StaffRole;
import com.khaidai.backend.repository.OrderRepository;
import com.khaidai.backend.repository.StaffRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

@Service
public class StaffService {

    private static final List<OrderStatus> ACTIVE_ORDER_STATUSES =
            List.of(OrderStatus.ACCEPTED, OrderStatus.PREPARING);

    private final StaffRepository staffRepository;
    private final OrderRepository orderRepository;

    @Value("${khaidai.admin.api-key:}")
    private String configuredAdminKey;

    public StaffService(
            StaffRepository staffRepository,
            OrderRepository orderRepository
    ) {
        this.staffRepository = staffRepository;
        this.orderRepository = orderRepository;
    }

    @Transactional(readOnly = true)
    public List<StaffResponse> getStaff(String adminKey) {
        validateAdminKey(adminKey);

        return staffRepository.findAllByOrderByRoleAscNameAsc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public StaffResponse createStaff(
            StaffRequests.CreateStaffRequest request,
            String adminKey
    ) {
        validateAdminKey(adminKey);

        if (request == null ||
                request.name() == null ||
                request.name().isBlank() ||
                request.role() == null) {
            throw badRequest("Staff name and role are required.");
        }

        String name = request.name().trim();

        if (name.length() > 100) {
            throw badRequest("Staff name cannot exceed 100 characters.");
        }

        StaffMember staff = new StaffMember(
                name,
                request.role(),
                cleanPhone(request.phone())
        );

        return toResponse(staffRepository.save(staff));
    }

    @Transactional
    public StaffResponse updateStaff(
            Long id,
            StaffRequests.UpdateStaffRequest request,
            String adminKey
    ) {
        validateAdminKey(adminKey);

        if (request == null ||
                request.name() == null ||
                request.name().isBlank()) {
            throw badRequest("Staff name is required.");
        }

        StaffMember staff = findStaff(id);
        String name = request.name().trim();

        if (name.length() > 100) {
            throw badRequest("Staff name cannot exceed 100 characters.");
        }

        staff.setName(name);
        staff.setPhone(cleanPhone(request.phone()));

        return toResponse(staffRepository.save(staff));
    }

    @Transactional
    public StaffResponse setActive(
            Long id,
            StaffRequests.ActiveRequest request,
            String adminKey
    ) {
        validateAdminKey(adminKey);

        if (request == null || request.active() == null) {
            throw badRequest("Active status is required.");
        }

        StaffMember staff = findStaff(id);

        if (!request.active() && staff.getRole() == StaffRole.CHEF) {
            long activeOrders =
                    orderRepository.countByAssignedChef_IdAndStatusIn(
                            id, ACTIVE_ORDER_STATUSES
                    );

            if (activeOrders > 0) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Reassign or complete this chef's active orders first."
                );
            }
        }

        staff.setActive(request.active());

        return toResponse(staffRepository.save(staff));
    }

    private StaffMember findStaff(Long id) {
        return staffRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Staff member not found."
                ));
    }

    private StaffResponse toResponse(StaffMember staff) {
        long activeOrders = staff.getRole() == StaffRole.CHEF
                ? orderRepository.countByAssignedChef_IdAndStatusIn(
                        staff.getId(), ACTIVE_ORDER_STATUSES
                )
                : 0;

        return new StaffResponse(
                staff.getId(),
                staff.getName(),
                staff.getRole(),
                staff.getPhone(),
                staff.isActive(),
                activeOrders,
                staff.getCreatedAt(),
                staff.getUpdatedAt()
        );
    }

    private String cleanPhone(String phone) {
        if (phone == null || phone.isBlank()) {
            return null;
        }

        String value = phone.trim();

        if (value.length() > 30) {
            throw badRequest("Phone cannot exceed 30 characters.");
        }

        return value;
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

    private ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST, message
        );
    }
}