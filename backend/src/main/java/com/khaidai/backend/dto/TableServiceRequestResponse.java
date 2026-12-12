package com.khaidai.backend.dto;

import com.khaidai.backend.entity.TableServiceRequestStatus;
import com.khaidai.backend.entity.TableServiceRequestType;
import java.time.Instant;

public record TableServiceRequestResponse(
        Long id,
        Integer tableNumber,
        TableServiceRequestType requestType,
        TableServiceRequestStatus status,
        Instant createdAt,
        Instant completedAt,
        Instant acknowledgedAt,
        boolean assigned
) {
}