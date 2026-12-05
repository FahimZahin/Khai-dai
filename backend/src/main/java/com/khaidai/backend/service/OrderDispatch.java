package com.khaidai.backend.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderDispatch {
    private final JdbcTemplate db;

    public OrderDispatch(JdbcTemplate db) {
        this.db = db;
    }

    @Scheduled(fixedDelay = 3000)
    @Transactional
    public void assignWaitingOrders() {
        var staff = db.queryForList("""
            select s.id, s.role from staff_members s
            where s.active and s.role in ('CHEF','WAITER')
              and exists (select 1 from chef_sessions x
                          where x.staff_id=s.id and x.expires_at>current_timestamp)
            order by s.id for update of s skip locked
            """);

        for (var person : staff) {
            long id = ((Number) person.get("id")).longValue();
            if ("CHEF".equals(person.get("role"))) {
                db.update("""
                    update restaurant_orders set assigned_chef_id=?
                    where id=(select id from restaurant_orders
                        where status='ACCEPTED' and assigned_chef_id is null
                        order by created_at,id limit 1 for update skip locked)
                    and not exists (select 1 from restaurant_orders
                        where assigned_chef_id=? and status in ('ACCEPTED','PREPARING'))
                    """, id, id);
            } else {
                db.update("""
                    update restaurant_orders set delivery_waiter_id=?
                    where id=(select id from restaurant_orders
                        where status='READY' and delivery_waiter_id is null
                        order by coalesce(ready_since,updated_at),id limit 1 for update skip locked)
                    and not exists (select 1 from restaurant_orders
                        where delivery_waiter_id=? and status='READY')
                    and not exists (select 1 from table_service_requests
                        where assigned_waiter_id=? and status='OPEN')
                    """, id, id, id);
            }
        }
    }
}
