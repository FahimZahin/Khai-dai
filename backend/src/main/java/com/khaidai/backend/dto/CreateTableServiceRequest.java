package com.khaidai.backend.dto;

import com.khaidai.backend.entity.TableServiceRequestType;

public record CreateTableServiceRequest(
        String tableToken,
        TableServiceRequestType requestType
) {
}