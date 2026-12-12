package com.khaidai.backend.repository;
import com.khaidai.backend.entity.TableServiceRequest;
import com.khaidai.backend.entity.TableServiceRequestStatus;
import com.khaidai.backend.entity.TableServiceRequestType;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
public interface TableServiceRequestRepository extends JpaRepository<TableServiceRequest,Long>{
@Override
@org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
Optional<TableServiceRequest> findById(Long id);
List<TableServiceRequest> findAllByTable_IdAndStatusOrderByCreatedAtAsc(Long tableId, TableServiceRequestStatus status);
boolean existsByTable_IdAndRequestTypeAndStatusIn(Long tableId,TableServiceRequestType requestType,Collection<TableServiceRequestStatus> statuses);
List<TableServiceRequest> findAllByAssignedWaiter_IdAndStatusInOrderByCreatedAtAsc(Long waiterId,Collection<TableServiceRequestStatus> statuses);
List<TableServiceRequest> findAllByAssignedWaiter_IdAndStatusOrderByCompletedAtDesc(Long waiterId,TableServiceRequestStatus status);
long countByAssignedWaiter_IdAndStatus(Long waiterId,TableServiceRequestStatus status);
List<TableServiceRequest> findAllByAssignedWaiterIsNullAndStatusOrderByCreatedAtAsc(TableServiceRequestStatus status);
Optional<TableServiceRequest> findTopByAssignedWaiterIsNotNullOrderByCreatedAtDesc();
List<TableServiceRequest> findAllByStatusOrderByCreatedAtAsc(TableServiceRequestStatus status);
}