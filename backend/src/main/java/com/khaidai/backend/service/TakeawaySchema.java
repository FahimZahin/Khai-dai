package com.khaidai.backend.service;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.ApplicationArguments;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class TakeawaySchema implements ApplicationRunner {

    private final JdbcTemplate db;

    public TakeawaySchema(JdbcTemplate db) {
        this.db = db;
    }

    @Override
    public void run(ApplicationArguments args) {
        var required = db.queryForList("""
            select is_nullable from information_schema.columns
            where table_schema=current_schema
              and table_name='restaurant_orders'
              and column_name='table_id'
              and is_nullable='NO'
            """, String.class);

        if (!required.isEmpty()) {
            db.execute(
                "alter table restaurant_orders alter column table_id drop not null"
            );
        }
    }
}