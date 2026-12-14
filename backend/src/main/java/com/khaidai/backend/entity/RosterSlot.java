package com.khaidai.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(
    name="roster_slots",
    uniqueConstraints=@UniqueConstraint(
        columnNames={"worker","duty_date"}
    )
)
public class RosterSlot {

    @Id
    @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;

    @Column(nullable=false)
    private long worker;

    @Column(name="duty_date",nullable=false)
    private java.time.LocalDate dutyDate;

    @Column(name="from_ms",nullable=false)
    private long fromMs;

    @Column(name="to_ms",nullable=false)
    private long toMs;

    @Column(nullable=false)
    private String decision;
}
