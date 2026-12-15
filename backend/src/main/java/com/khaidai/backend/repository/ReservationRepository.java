package com.khaidai.backend.repository;

import com.khaidai.backend.entity.Reservation;
import com.khaidai.backend.entity.ReservationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface ReservationRepository
        extends JpaRepository<Reservation, Long> {

    List<Reservation> findAllByOrderByCreatedAtDescIdDesc();

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Reservation r where r.depositReference = :reference")
    java.util.Optional<Reservation> findByReceiptForUpdate(@Param("reference") String reference);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Reservation r where r.id = :id")
    java.util.Optional<Reservation> findForUpdate(@Param("id") Long id);

    @Query("""
        select count(r) from Reservation r
        where r.restaurantTable.id = :tableId and r.status in :statuses
          and r.reservationEnd > :now and r.partySize > :seats
        """)
    long countTooLargeForCapacity(
        @Param("tableId") Long tableId,
        @Param("statuses") List<ReservationStatus> statuses,
        @Param("now") LocalDateTime now,
        @Param("seats") int seats
    );

    List<Reservation> findAllByReservationStartGreaterThanEqualAndReservationStartLessThanOrderByReservationStartAsc(
        java.time.LocalDateTime from,
        java.time.LocalDateTime to
    );

    @Query("""
        select count(r) + (select count(p) from WalkIn p join p.seats s where s=:tableId and p.untilTime > :requestedStart)
        from Reservation r
        where r.restaurantTable.id = :tableId
          and r.status in :statuses
          and r.reservationStart < :requestedEnd
          and r.reservationEnd > :requestedStart
    """)
    long countOverlapping(
        @Param("tableId") Long tableId,
        @Param("requestedStart") LocalDateTime requestedStart,
        @Param("requestedEnd") LocalDateTime requestedEnd,
        @Param("statuses") List<ReservationStatus> statuses
    );

    @Query("""
        select count(r) + (select count(p) from WalkIn p join p.seats s where s=:tableId and p.untilTime > :requestedStart)
        from Reservation r
        where r.restaurantTable.id = :tableId
          and r.id <> :reservationId
          and r.status in :statuses
          and r.reservationStart < :requestedEnd
          and r.reservationEnd > :requestedStart
    """)
    long countOverlappingExcept(
        @Param("tableId") Long tableId,
        @Param("reservationId") Long reservationId,
        @Param("requestedStart") LocalDateTime requestedStart,
        @Param("requestedEnd") LocalDateTime requestedEnd,
        @Param("statuses") List<ReservationStatus> statuses
    );
}
