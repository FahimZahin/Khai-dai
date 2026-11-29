package com.khaidai.backend.repository;

import com.khaidai.backend.entity.TableServiceRequest;
import com.khaidai.backend.entity.TableServiceRequestStatus;
import com.khaidai.backend.entity.TableServiceRequestType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface TableServiceRequestRepository
        extends JpaRepository<TableServiceRequest, Long> {

    boolean existsByTable_IdAndRequestTypeAndStatusIn(
            Long tableId,
            TableServiceRequestType requestType,
            Collection<TableServiceRequestStatus> statuses
    );

    List<TableServiceRequest> findAllByTable_AssignedWaiter_IdAndStatusInOrderByCreatedAtAsc(
            Long waiterId,
            Collection<TableServiceRequestStatus> statuses
    );

    List<TableServiceRequest> findAllByTable_AssignedWaiter_IdAndStatusOrderByCompletedAtDesc(
            Long waiterId,
            TableServiceRequestStatus status
    );
}