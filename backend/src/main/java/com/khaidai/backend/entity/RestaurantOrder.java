
package com.khaidai.backend.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "restaurant_orders")
public class RestaurantOrder {

    @Column(name="cashier_code")
    public String cashierCode;

    private String pickupDigest;

    public String parcelName;
    public String parcelPhone;

    public Integer packingFee;

    public java.time.Instant pickupAt;

    @jakarta.persistence.Column(name="prep_start")
    private java.time.Instant prepStart;

    public boolean held() {
        return prepStart != null &&
            prepStart.isAfter(java.time.Instant.now());
    }

    public void plan(java.time.Instant start) {
        prepStart = start;
    }

    public String issuePickup() {
        byte[] bytes = new byte[5];

        new java.security.SecureRandom().nextBytes(bytes);

        String code = java.util.HexFormat.of()
                .withUpperCase()
                .formatHex(bytes);

        pickupDigest = digest(code);

        return code;
    }

    private static String digest(String code) {
        try {
            return java.util.HexFormat.of().formatHex(
                java.security.MessageDigest
                    .getInstance("SHA-256")
                    .digest(
                        code.getBytes(
                            java.nio.charset.StandardCharsets.UTF_8
                        )
                    )
            );
        } catch (java.security.NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    public boolean matchesPickup(String code) {
        return pickupDigest == null ||
            (
                code != null &&
                pickupDigest.equals(
                    digest(code.trim().toUpperCase(java.util.Locale.ROOT))
                )
            );
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_number", nullable = false, unique = true, length = 50)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "table_id")
    private RestaurantTable restaurantTable;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private OrderStatus status = OrderStatus.PENDING;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_chef_id")
    private StaffMember assignedChef;

    @Column(name = "delivery_waiter_id")
    private Long deliveryWaiterId;

    @Column(name = "ready_since")
    private Instant readySince;

    public Long getDeliveryWaiterId() { return deliveryWaiterId; }
    public void setDeliveryWaiterId(Long id) { deliveryWaiterId = id; }
    public Instant deliveryStart() { return readySince == null ? updatedAt : readySince; }

    @Column(name = "total_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @Column(name = "total_preparation_work_minutes", nullable = false)
    private Integer totalPreparationWorkMinutes = 0;

    @Column(name = "customer_note", length = 500)
    private String customerNote;

    @Column(name = "inventory_deducted", nullable = false)
    private boolean inventoryDeducted = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(
        mappedBy = "order",
        cascade = CascadeType.ALL,
        orphanRemoval = true
    )
    private List<OrderItem> items = new ArrayList<>();

    @Column(name = "reservation_credit", precision = 10, scale = 2)
    private BigDecimal reservationCredit;

    public BigDecimal getReservationCredit() {
        return reservationCredit == null ? BigDecimal.ZERO : reservationCredit;
    }

    public void setReservationCredit(BigDecimal credit) {
        this.reservationCredit = credit;
    }

    public RestaurantOrder() {
    }

    public RestaurantOrder(
            String orderNumber,
            RestaurantTable restaurantTable,
            String customerNote
    ) {
        this.orderNumber = orderNumber;
        this.restaurantTable = restaurantTable;
        this.customerNote = customerNote;
        this.status = OrderStatus.PENDING;
    }

    public void addItem(OrderItem item) {
        items.add(item);
        item.setOrder(this);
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

    public Long getId() {
        return id;
    }

    public String getOrderNumber() {
        return orderNumber;
    }

    public boolean isTakeaway() { return restaurantTable == null; }

    public Integer tableNumber() {
        return isTakeaway() ? null : restaurantTable.getTableNumber();
    }

    public RestaurantTable getRestaurantTable() {
        return restaurantTable;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public void setStatus(OrderStatus status) {
        if (status == OrderStatus.READY && this.status != status) {
            readySince = Instant.now();
        }
        this.status = status;
    }

    public boolean usesStations() {
        return items.stream().anyMatch(i -> i.getStation() != null);
    }

    public boolean isInventoryDeducted() {
        return inventoryDeducted;
    }

    public void setInventoryDeducted(boolean inventoryDeducted) {
        this.inventoryDeducted = inventoryDeducted;
    }

    public StaffMember getAssignedChef() {
        return assignedChef;
    }

    public void setAssignedChef(StaffMember assignedChef) {
        this.assignedChef = assignedChef;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public void setTotalAmount(BigDecimal totalAmount) {
        this.totalAmount = totalAmount;
    }

    public Integer getTotalPreparationWorkMinutes() {
        return totalPreparationWorkMinutes;
    }

    public void setTotalPreparationWorkMinutes(
            Integer totalPreparationWorkMinutes
    ) {
        this.totalPreparationWorkMinutes = totalPreparationWorkMinutes;
    }

    public String getCustomerNote() {
        return customerNote;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public List<OrderItem> getItems() {
        return items;
    }
}
