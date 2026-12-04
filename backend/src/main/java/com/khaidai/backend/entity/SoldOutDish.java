package com.khaidai.backend.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Column;

@Entity
@Table(name = "sold_out_dishes")
public class SoldOutDish {
    @Id
    @Column(name = "food_id")
    private Integer foodId;

    protected SoldOutDish() {}
}