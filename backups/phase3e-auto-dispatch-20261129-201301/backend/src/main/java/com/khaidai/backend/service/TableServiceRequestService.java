package com.khaidai.backend.service;

import com.khaidai.backend.dto.CreateTableServiceRequest;
import com.khaidai.backend.dto.TableServiceRequestResponse;
import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.TableRepository;
import com.khaidai.backend.repository.TableServiceRequestRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class TableServiceRequestService {

    private static final List<TableServiceRequestStatus> ACTIVE =
            List.of(TableServiceRequestStatus.OPEN);

    private final TableRepository tableRepository;
    private final TableServiceRequestRepository requestRepository;
    private final WaiterAuthService waiterAuthService;

    public TableServiceRequestService(
            TableRepository tableRepository,
            TableServiceRequestRepository requestRepository,
            WaiterAuthService waiterAuthService
    ) {
        this.tableRepository = tableRepository;
        this.requestRepository = requestRepository;
        this.waiterAuthService = waiterAuthService;
    }

    @Transactional
    public TableServiceRequestResponse create(CreateTableServiceRequest request) {
        if (request == null || request.tableToken() == null ||
                request.tableToken().isBlank() || request.requestType() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A valid table QR token and request type are required.");
        }

        RestaurantTable table = tableRepository
                .findByQrTokenAndActiveTrue(request.tableToken().trim())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Invalid or inactive restaurant table."));

        if (table.getAssignedWaiter() == null || !table.getAssignedWaiter().isActive()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "No active waiter is assigned to this table right now.");
        }

        if (requestRepository.existsByTable_IdAndRequestTypeAndStatusIn(
                table.getId(), request.requestType(), ACTIVE)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This request is already active for your table.");
        }

        return toResponse(requestRepository.save(
                new TableServiceRequest(table, request.requestType())));
    }

    @Transactional(readOnly = true)
    public List<TableServiceRequestResponse> getActive(String authorization) {
        var waiter = waiterAuthService.authenticate(authorization);
        return requestRepository
                .findAllByTable_AssignedWaiter_IdAndStatusInOrderByCreatedAtAsc(
                        waiter.chefId(), ACTIVE)
                .stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<TableServiceRequestResponse> getHistory(String authorization) {
        var waiter = waiterAuthService.authenticate(authorization);
        return requestRepository
                .findAllByTable_AssignedWaiter_IdAndStatusOrderByCompletedAtDesc(
                        waiter.chefId(), TableServiceRequestStatus.COMPLETED)
                .stream().limit(100).map(this::toResponse).toList();
    }

    @Transactional
    public TableServiceRequestResponse complete(Long requestId, String authorization) {
        var waiter = waiterAuthService.authenticate(authorization);
        TableServiceRequest request = requestRepository.findById(requestId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Service request not found."));

        if (request.getTable().getAssignedWaiter() == null ||
                !request.getTable().getAssignedWaiter().getId().equals(waiter.chefId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "This table is not assigned to you.");
        }
        if (request.getStatus() != TableServiceRequestStatus.OPEN) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This request has already been completed.");
        }
        request.complete();
        return toResponse(requestRepository.save(request));
    }

    private TableServiceRequestResponse toResponse(TableServiceRequest request) {
        return new TableServiceRequestResponse(
                request.getId(),
                request.getTable().getTableNumber(),
                request.getRequestType(),
                request.getStatus(),
                request.getCreatedAt(),
                request.getCompletedAt()
        );
    }
}