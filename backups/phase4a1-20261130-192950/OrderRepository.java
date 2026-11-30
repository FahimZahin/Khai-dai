
package com.khaidai.backend.repository;

import com.khaidai.backend.entity.RestaurantOrder;
import com.khaidai.backend.entity.OrderStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface OrderRepository
        extends JpaRepository<RestaurantOrder, Long> {

    Optional<RestaurantOrder> findByOrderNumber(String orderNumber);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        select restaurantOrder
        from RestaurantOrder restaurantOrder
        where restaurantOrder.orderNumber = :orderNumber
    """)
    Optional<RestaurantOrder> findByOrderNumberForUpdate(
            @Param("orderNumber") String orderNumber
    );

    List<RestaurantOrder> findAllByStatusOrderByCreatedAtAsc(
            OrderStatus status
    );

    List<RestaurantOrder> findAllByStatusInOrderByCreatedAtDesc(
            List<OrderStatus> statuses
    );
    List<RestaurantOrder> findAllByOrderByCreatedAtDesc();

    List<RestaurantOrder> findAllByAssignedChef_IdOrderByCreatedAtDesc(Long chefId);

    List<RestaurantOrder> findAllByRestaurantTable_AssignedWaiter_IdAndStatusOrderByCreatedAtAsc(
            Long waiterId,
            OrderStatus status
    );

    List<RestaurantOrder> findAllByRestaurantTable_AssignedWaiter_IdAndStatusInOrderByCreatedAtDesc(
            Long waiterId,
            List<OrderStatus> statuses
    );

    long countByAssignedChef_IdAndStatusIn(
            Long chefId,
            List<OrderStatus> statuses
    );

    List<RestaurantOrder> findAllByCreatedAtGreaterThanEqualAndCreatedAtLessThanOrderByCreatedAtAsc(
            Instant fromInclusive,
            Instant toExclusive
    );
    long countByRestaurantTable_AssignedWaiter_IdAndStatus(
            Long waiterId,
            OrderStatus status
    );
}
