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
            select s.id, s.role, s.kitchen_station from staff_members s
            where s.active and coalesce(s.dispatch_paused,false)=false and s.role in ('CHEF','WAITER')
              and exists (select 1 from chef_sessions x
                          where x.staff_id=s.id and x.expires_at>current_timestamp)
            order by case when s.role='CHEF' and s.kitchen_station is not null then 0 else 1 end,
                     s.id for update of s skip locked
            """);

        var chefs=staff.stream()
            .filter(s->"CHEF".equals(s.get("role")))
            .map(s->((Number)s.get("id")).longValue())
            .toList();

        var idle=new java.util.LinkedHashMap<Long,String>();

        for (var person : staff) {
            long id = ((Number) person.get("id")).longValue();
            boolean chef = "CHEF".equals(person.get("role"));
            if (!chef && db.queryForObject(
                    "select count(*) from table_cleaning where waiter_id=?",
                    Integer.class,id) > 0) {
                continue;
            }

            if (assignStationWork(id, chef, (String)person.get("kitchen_station"))) continue;
            if (chef) {
                int assigned=db.update("""
                    update restaurant_orders set assigned_chef_id=?
                    where id=(select id from restaurant_orders
                        where status in ('ACCEPTED','PREPARING') and assigned_chef_id is null and (prep_start is null or prep_start<=current_timestamp)
                        and not exists (select 1 from order_items i where i.order_id=restaurant_orders.id and i.station is not null)
                        order by created_at,id limit 1 for update skip locked)
                    and not exists (select 1 from restaurant_orders
                        where assigned_chef_id=? and status in ('ACCEPTED','PREPARING'))
                    """, id, id);

                if(assigned==0) {
                    idle.put(
                        id,
                        (String)person.get("kitchen_station")
                    );
                }
            } else {
                int delivered = db.update("""
                    update restaurant_orders set delivery_waiter_id=?
                    where id=(select id from restaurant_orders
                        where table_id is not null and status='READY' and delivery_waiter_id is null
                        and not exists (select 1 from order_items i where i.order_id=restaurant_orders.id and i.station is not null)
                        order by coalesce(ready_since,updated_at),id limit 1 for update skip locked)
                    and not exists (select 1 from restaurant_orders
                        where delivery_waiter_id=? and status='READY')
                    and not exists (select 1 from table_service_requests
                        where assigned_waiter_id=? and status='OPEN')
                    """, id, id, id);

                if (delivered == 0) {
                    db.update("""
                        update table_cleaning
                        set waiter_id=?
                        where table_id=(
                            select c.table_id
                            from table_cleaning c
                            where c.waiter_id is null
                            or not exists (
                                select 1
                                from staff_members s
                                join chef_sessions x on x.staff_id=s.id
                                where s.id=c.waiter_id
                                and s.active
                                and s.role='WAITER'
                                and x.expires_at>current_timestamp
                            )
                            order by c.queued_at,c.table_id
                            limit 1
                            for update skip locked
                        )
                        """,id);
                }
            }
        }
        idle.forEach((id,station)->
            helpQueue(id,station,chefs)
        );
    }

    private boolean helpQueue(
        long helper,
        String station,
        java.util.List<Long> chefs
    ) {
        if (chefs.size()<2) {
            return false;
        }

        var choices=db.query("""
            select
                q.order_id,
                q.id,
                q.task_chef

            from (

                select
                    i.order_id,
                    i.id,
                    i.station,
                    i.task_state,
                    i.task_chef,

                    i.preparation_time_minutes*i.quantity
                        as effort,

                    sum(
                        i.preparation_time_minutes*i.quantity
                    ) over(
                        partition by i.task_chef
                    ) as workload

                from order_items i

                join restaurant_orders o
                    on o.id=i.order_id

                where o.status in (
                    'ACCEPTED',
                    'PREPARING'
                )

                and (
                    o.prep_start is null
                    or o.prep_start<=current_timestamp
                )

                and i.task_state in (
                    'QUEUED',
                    'COOKING'
                )

                and i.station is not null

            ) q

            where q.task_state='QUEUED'

            and q.effort>0

            and q.workload>q.effort

            and q.station=coalesce(?,q.station)

            order by
                q.workload desc,
                abs(q.workload-2*q.effort),
                q.id desc

            """,
            (r,n)->new long[]{
                r.getLong(1),
                r.getLong(2),
                r.getLong(3)
            },
            station
        );

        for(var x:choices) {

            if(
                x[2]==helper ||
                !chefs.contains(x[2])
            ) {
                continue;
            }

            var locked=db.queryForList("""
                select id
                from restaurant_orders

                where id=?

                and status in (
                    'ACCEPTED',
                    'PREPARING'
                )

                and (
                    prep_start is null
                    or prep_start<=current_timestamp
                )

                for update skip locked

                """,
                Long.class,
                x[0]
            );

            if(locked.isEmpty()) {
                continue;
            }

            int moved=db.update("""
                update order_items

                set task_chef=?

                where id=?

                and task_chef=?

                and task_state='QUEUED'

                and exists(

                    select 1
                    from order_items other

                    where other.order_id=?

                    and other.id<>?

                    and other.task_chef=?

                    and other.task_state in (
                        'QUEUED',
                        'COOKING'
                    )
                )

                """,
                helper,
                x[1],
                x[2],
                x[0],
                x[1],
                x[2]
            );

            if(moved==1) {
                return true;
            }
        }

        return false;
    }

    // Staff rows are locked above. Lock the parent before changing any of its lines,
    // in the same order used by preparation, cancellation and pickup.
    private boolean assignStationWork(long id, boolean chef, String station) {
        String owner = chef ? "task_chef" : "task_waiter";
        String states = chef ? "('QUEUED','COOKING')" : "('READY')";
        String legacy = chef ? "assigned_chef_id=? and status in ('ACCEPTED','PREPARING')" :
            "delivery_waiter_id=? and status='READY'";
        String active = "o.status in ('ACCEPTED','PREPARING','READY')";
        if (chef) active +=
            " and (o.prep_start is null or o.prep_start<=current_timestamp)";

        if (!chef) active += " and o.table_id is not null";
        int busy = db.queryForObject("select count(*) from restaurant_orders o where " + legacy +
            " or (" + active + " and exists (select 1 from order_items i where i.order_id=o.id and i." +
            owner + "=? and i.task_state in " + states + "))", Integer.class, id, id);
        if (busy > 0) return true;
        if (!chef && db.queryForObject("select count(*) from table_service_requests where assigned_waiter_id=? and status='OPEN'",
                Integer.class, id) > 0) return true;

        String eligible = "i.task_state in " + states + " and (i." + owner + " is null or not exists " +
            "(select 1 from staff_members s join chef_sessions x on x.staff_id=s.id where s.id=i." +
            owner + " and s.active and x.expires_at>current_timestamp))";
        Object[] args = new Object[0];
        if (chef && station != null) {
            eligible += " and i.station=?";
            args = new Object[]{station};
        }
        var parents = db.queryForList("select o.id from restaurant_orders o where " + active +
            " and exists (select 1 from order_items i where i.order_id=o.id and " + eligible +
            ") order by o.created_at,o.id limit 1 for update skip locked", Long.class, args);
        if (parents.isEmpty()) return false;
        long order = parents.get(0);
        var params = new java.util.ArrayList<Object>();
        params.add(order);
        java.util.Collections.addAll(params, args);
        var candidates = db.queryForList("select i.id,i.station from order_items i where i.order_id=? and " +
            eligible + " order by " + (chef ? "i.id" : "i.pickup_since,i.id"), params.toArray());
        if (candidates.isEmpty()) return false;
        var first = candidates.get(0);
        for (var line : candidates) {
            if (!chef || line.get("station").equals(first.get("station"))) {
                db.update("update order_items set " + owner + "=? where id=?", id, line.get("id"));
                if (!chef) break;
            }
        }
        return true;
    }
}
