package com.khaidai.backend.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "food_station_assignments",
    uniqueConstraints = @UniqueConstraint(
        name = "uk_food_station_food_id",
        columnNames = "food_id"))
public class FoodStationAssignment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "food_id", nullable = false)
    private Integer foodId;

    @Column(name = "food_name", nullable = false, length = 120)
    private String foodName;

    @Enumerated(EnumType.STRING)
    @Column(name = "station", nullable = false, length = 30)
    private KitchenStation station;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected FoodStationAssignment() {}

    public FoodStationAssignment(Integer foodId, String foodName,
                                 KitchenStation station) {
        this.foodId = foodId;
        this.foodName = foodName;
        this.station = station;
        this.updatedAt = Instant.now();
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public Integer getFoodId() { return foodId; }
    public String getFoodName() { return foodName; }
    public KitchenStation getStation() { return station; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void update(String name, KitchenStation value) {
        this.foodName = name;
        this.station = value;
        this.updatedAt = Instant.now();
    }
}
