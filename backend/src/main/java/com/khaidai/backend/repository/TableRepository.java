
package com.khaidai.backend.repository;

import com.khaidai.backend.entity.RestaurantTable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TableRepository
        extends JpaRepository<RestaurantTable, Long> {

    Optional<RestaurantTable> findByQrTokenAndActiveTrue(
            String qrToken
    );

    Optional<RestaurantTable> findByTableNumber(
            Integer tableNumber
    );

    boolean existsByTableNumber(Integer tableNumber);

    List<RestaurantTable> findAllByOrderByTableNumberAsc();

    List<RestaurantTable> findAllByActiveTrueOrderByTableNumberAsc();

    List<RestaurantTable> findAllByAssignedWaiter_IdAndActiveTrueOrderByTableNumberAsc(
            Long waiterId
    );

    long countByAssignedWaiter_IdAndActiveTrue(Long waiterId);

    @org.springframework.data.jpa.repository.Lock(
        jakarta.persistence.LockModeType.PESSIMISTIC_WRITE
    )
    @org.springframework.data.jpa.repository.Query("""
        select t from RestaurantTable t
        where t.tableNumber = :tableNumber and t.active = true
    """)
    Optional<RestaurantTable> findActiveByTableNumberForUpdate(
        @org.springframework.data.repository.query.Param("tableNumber")
        Integer tableNumber
    );}
