
package com.khaidai.backend.repository;

import com.khaidai.backend.entity.RestaurantTable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TableRepository
        extends JpaRepository<RestaurantTable, Long> {

    @org.springframework.data.jpa.repository.Query(
        "select count(p) from WalkIn p join p.seats s where s=:id"
    )
    long walkCount(
        @org.springframework.data.repository.query.Param("id")
        Long id
    );

    @org.springframework.data.jpa.repository.Query(
        "select count(c) from TableCleaning c where c.tableId=:id")
    long cleaningCount(
        @org.springframework.data.repository.query.Param("id") Long id
    );

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query(value="""
        insert into table_cleaning(table_id,job,queued_at)
        select :id,:job,current_timestamp
        where not exists (
            select 1 from table_cleaning where table_id=:id
        )
        """,nativeQuery=true)
    void queueCleaning(
        @org.springframework.data.repository.query.Param("id") Long id,
        @org.springframework.data.repository.query.Param("job") String job
    );

    Optional<RestaurantTable> findByQrTokenAndActiveTrue(
            String qrToken
    );

    @org.springframework.data.jpa.repository.Query("""
        select r.restaurantTable from Reservation r
        where r.depositReference = :reference and r.depositState = 'PAID'
          and r.status = com.khaidai.backend.entity.ReservationStatus.CONFIRMED
          and r.checkedInAt is not null and r.restaurantTable.active = true
          and r.reservationStart <= :now and r.reservationEnd > :now
        """)
    Optional<RestaurantTable> findCheckedInTable(
        @org.springframework.data.repository.query.Param("reference") String reference,
        @org.springframework.data.repository.query.Param("now") java.time.LocalDateTime now
    );

    default Optional<RestaurantTable> resolveForService(String token) {

        var t=resolveCustomerTable(token)
            .flatMap(x->findActiveByTableNumberForUpdate(
                x.getTableNumber()
            ));

        if(t.isPresent() && cleaningCount(t.get().getId())>0){
            throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.CONFLICT,
                "Table cleaning pending"
            );
        }

        return t;
    }

    default Optional<RestaurantTable> resolveCustomerTable(String token) {
        if (token.startsWith("receipt:")) {
            return findCheckedInTable(token.substring(8),
                java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Dhaka")));
        }
        return findByQrTokenAndActiveTrue(token);
    }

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
