package com.khaidai.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "visit_reward_rules")
public class VisitRewardRule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String rewardName;

    @Column(nullable = false)
    private int visits;

    protected VisitRewardRule() {}
}
