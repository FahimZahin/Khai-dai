package com.khaidai.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "reward_visits")
public class RewardVisit {

    @Id
    private Long reservationId;

    @Column(nullable = false)
    private java.util.UUID redemptionId;

    protected RewardVisit() {}
}
