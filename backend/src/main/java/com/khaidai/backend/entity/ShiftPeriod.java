package com.khaidai.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(
    name="shift_periods",
    indexes=@Index(
        name="shift_by_staff",
        columnList="worker,begin_ms"
    )
)
public class ShiftPeriod {

    @Id
    @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;

    @Column(nullable=false)
    private long worker;

    @Column(name="begin_ms",nullable=false)
    private long beginMs;

    @Column(name="end_ms")
    private Long endMs;

    @Column(nullable=false)
    private String phase;
}
