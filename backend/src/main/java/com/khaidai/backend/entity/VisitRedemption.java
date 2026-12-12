package com.khaidai.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "visit_redemptions")
public class VisitRedemption {

    @Id
    private java.util.UUID id;

    @Column(nullable = false, length = 11)
    private String phone;

    @Column(nullable = false, length = 100)
    private String rewardName;

    @Column(nullable = false)
    private int visits;

    @Column(nullable = false)
    private java.time.Instant redeemedAt;

    protected VisitRedemption() {}
}
