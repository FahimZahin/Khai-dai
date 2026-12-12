package com.khaidai.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "cash_closes")
public class CashClose {

    @Id
    private java.time.LocalDate closeDate;

    @Column(nullable = false, precision = 16, scale = 2)
    private java.math.BigDecimal recorded;

    @Column(nullable = false, precision = 16, scale = 2)
    private java.math.BigDecimal counted;

    @Column(nullable = false, length = 100)
    private String managerName;

    @Column(nullable = false, length = 500)
    private String explanation;

    @Column(nullable = false)
    private java.time.Instant closedAt;

    protected CashClose() {}
}
