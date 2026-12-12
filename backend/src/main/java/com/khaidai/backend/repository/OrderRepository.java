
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

    @Query("""
        select o from RestaurantOrder o
        where o.restaurantTable is not null and o.status = com.khaidai.backend.entity.OrderStatus.READY
          and not exists (select i.id from OrderItem i where i.order=o and i.station is not null)
          and (o.deliveryWaiterId = :id or coalesce(o.readySince,o.updatedAt) <= :cutoff)
        order by coalesce(o.readySince,o.updatedAt),o.id
        """)
    List<RestaurantOrder> deliveryQueue(@Param("id") Long id, @Param("cutoff") Instant cutoff);

    @Query("""
        select o from RestaurantOrder o left join o.restaurantTable.assignedWaiter w
        where o.status = com.khaidai.backend.entity.OrderStatus.SERVED
          and (o.deliveryWaiterId = :id or (o.deliveryWaiterId is null and w.id = :id))
        order by o.updatedAt desc
        """)
    List<RestaurantOrder> deliveryHistory(@Param("id") Long id);

    @Query("select count(distinct i.order.id) from OrderItem i where i.taskChef=:id " +
           "and i.taskState in ('QUEUED','COOKING') and i.order.status in :active")
    long stationChefLoad(@Param("id") Long id, @Param("active") List<OrderStatus> active);

    @Query("select count(i) from OrderItem i where i.taskWaiter=:id and i.taskState='READY' " +
           "and i.order.status in :active")
    long stationPickups(@Param("id") Long id, @Param("active") List<OrderStatus> active);

    long countByDeliveryWaiterIdAndStatus(Long id, OrderStatus status);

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
