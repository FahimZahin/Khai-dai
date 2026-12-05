package com.khaidai.backend.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDateTime;

@Entity
@Table(name = "reservations", indexes = {
    @Index(name = "idx_reservation_table_time",
           columnList = "table_id,reservation_start,reservation_end"),
    @Index(name = "idx_reservation_status",
           columnList = "status")
})
public class Reservation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "table_id", nullable = false)
    private RestaurantTable restaurantTable;

    @Column(name = "customer_name", nullable = false, length = 100)
    private String customerName;

    @Column(name = "customer_phone", nullable = false, length = 30)
    private String customerPhone;

    @Column(name = "customer_email", length = 150)
    private String customerEmail;

    @Column(name = "party_size", nullable = false)
    private Integer partySize;

    @Column(name = "reservation_start", nullable = false)
    private LocalDateTime reservationStart;

    @Column(name = "reservation_end", nullable = false)
    private LocalDateTime reservationEnd;

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ReservationStatus status = ReservationStatus.PENDING;

    @Column(name = "special_request", length = 500)
    private String specialRequest;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    // Null deposit fields identify bookings created before mandatory deposits.
    @Column(name = "deposit_reference", unique = true, length = 30)
    private String depositReference;

    @Column(name = "deposit_amount", precision = 10, scale = 2)
    private java.math.BigDecimal depositAmount;

    @Column(name = "deposit_state", length = 24)
    private String depositState;

    @Column(name = "deposit_expires_at")
    private Instant depositExpiresAt;

    @Column(name = "deposit_validation_id", unique = true)
    private String depositValidationId;

    @Column(name = "checked_in_at")
    private Instant checkedInAt;

    public Instant getCheckedInAt() { return checkedInAt; }

    public void recordCheckIn(Instant arrival) {
        if (checkedInAt == null) checkedInAt = arrival;
    }

    public Reservation() {}

    @Column(name = "deposit_credit_order_number", unique = true, length = 50)
    private String depositCreditOrderNumber;

    public String getDepositCreditOrderNumber() { return depositCreditOrderNumber; }

    public String getDepositReference() { return depositReference; }

    public String getDepositState() { return depositState; }

    public void startDeposit(String reference, Instant expiry) {
        depositReference = reference;
        depositAmount = new java.math.BigDecimal("200.00");
        depositState = "AWAITING";
        depositExpiresAt = expiry;
    }

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public RestaurantTable getRestaurantTable() { return restaurantTable; }
    public void setRestaurantTable(RestaurantTable value) { restaurantTable = value; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String value) { customerName = value; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String value) { customerPhone = value; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String value) { customerEmail = value; }
    public Integer getPartySize() { return partySize; }
    public void setPartySize(Integer value) { partySize = value; }
    public LocalDateTime getReservationStart() { return reservationStart; }
    public void setReservationStart(LocalDateTime value) { reservationStart = value; }
    public LocalDateTime getReservationEnd() { return reservationEnd; }
    public void setReservationEnd(LocalDateTime value) { reservationEnd = value; }
    public Integer getDurationMinutes() { return durationMinutes; }
    public void setDurationMinutes(Integer value) { durationMinutes = value; }
    public ReservationStatus getStatus() { return status; }
    public void setStatus(ReservationStatus value) { status = value; }
    public String getSpecialRequest() { return specialRequest; }
    public void setSpecialRequest(String value) { specialRequest = value; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}