package com.khaidai.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name="table_cleaning")
public class TableCleaning {

    @Id
    private Long tableId;

    @Column(nullable=false, unique=true)
    private String job;

    @Column(nullable=false)
    private java.time.Instant queuedAt;

    private Long waiterId;

    protected TableCleaning() {}
}