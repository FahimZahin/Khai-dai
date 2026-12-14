package com.khaidai.backend.controller;

import com.khaidai.backend.entity.KitchenStation;
import com.khaidai.backend.service.*;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
@CrossOrigin(originPatterns={"http://localhost:*","http://127.0.0.1:*","http://192.168.*:*","http://10.*:*","http://172.*:*"})
public class StationTaskController {
    private final StationTasks tasks;
    private final KitchenStationService manager;
    private final ChefAuthService chefs;
    private final WaiterAuthService waiters;
    private final JdbcTemplate db;

    public StationTaskController(StationTasks tasks, KitchenStationService manager,
            ChefAuthService chefs, WaiterAuthService waiters, JdbcTemplate db) {
        this.tasks=tasks; this.manager=manager; this.chefs=chefs; this.waiters=waiters; this.db=db;
    }

    public record StaffLoad(long id, String name, String role, String station, boolean online,
                            long dishes, long orders, long calls, boolean paused) {}

    @GetMapping("/admin/staff/live-coverage")
    public List<StaffLoad> liveCoverage(@RequestHeader("X-Admin-Key") String key) {
        manager.validate(key);
        return db.query("""
            select s.id,s.name,s.role,s.kitchen_station,
              exists(select 1 from chef_sessions x where x.staff_id=s.id and x.expires_at>current_timestamp),
              (select count(*) from order_items i join restaurant_orders o on o.id=i.order_id
               where o.status in ('ACCEPTED','PREPARING','READY') and
                 ((i.task_chef=s.id and i.task_state in ('QUEUED','COOKING')) or
                  (i.task_waiter=s.id and i.task_state='READY'))),
              (select count(*) from restaurant_orders o where
                (o.assigned_chef_id=s.id and o.status in ('ACCEPTED','PREPARING')) or
                (o.delivery_waiter_id=s.id and o.status='READY')),
              (select count(*) from table_service_requests q where q.assigned_waiter_id=s.id and q.status='OPEN') + (select count(*) from table_cleaning c where c.waiter_id=s.id),coalesce(s.dispatch_paused,false)
            from staff_members s where s.active order by s.role,s.name,s.id
            """, (r,n) -> new StaffLoad(r.getLong(1),r.getString(2),r.getString(3),r.getString(4),
                    r.getBoolean(5),r.getLong(6),r.getLong(7),r.getLong(8),r.getBoolean(9)));
    }
    public record Pace(
        long id,
        String name,
        long tickets,
        double minutes,
        long onTime
    ) {}

    @GetMapping("/admin/station-tasks/pace")
    public List<Pace> pace(@RequestHeader("X-Admin-Key") String key) {
        manager.validate(key);

        return db.query("""
            select
                s.id,
                s.name,
                count(*),
                avg(p.seconds_taken)/60.0,
                sum(case when p.seconds_taken<=p.target then 1 else 0 end)
            from (
                select
                    i.task_chef,
                    i.preparation_time_minutes*60 as target,
                    extract(epoch from i.pickup_since)
                    -extract(epoch from i.cook_started) as seconds_taken
                from order_items i
                join restaurant_orders o on o.id=i.order_id
                where i.pickup_since>=?
                  and i.pickup_since>=i.cook_started
                  and i.task_state in ('READY','SERVED')
                  and o.status not in ('CANCELLED','REJECTED')
            ) p
            join staff_members s on s.id=p.task_chef
            group by s.id,s.name
            order by s.name,s.id
            """,
            (r,n)->new Pace(
                r.getLong(1),
                r.getString(2),
                r.getLong(3),
                r.getDouble(4),
                r.getLong(5)
            ),
            java.sql.Timestamp.from(
                java.time.Instant.now().minusSeconds(86400)
            )
        );
    }

    public record Coverage(long id, String name, String station) {}
    public record Board(List<StationTasks.Ticket> tickets, List<Coverage> chefs) {}
    public record Change(String state) {}
    public record Routing(KitchenStation station) {}

    @GetMapping("/admin/station-tasks")
    public Board overview(@RequestHeader("X-Admin-Key") String key) {
        manager.validate(key);
        return new Board(tasks.board("manager",0), db.query(
            "select id,name,kitchen_station from staff_members where active and role='CHEF' order by name,id",
            (r,n) -> new Coverage(r.getLong(1),r.getString(2),r.getString(3))));
    }
    @PutMapping("/admin/station-tasks/coverage/{id}")
    public void coverage(@RequestHeader("X-Admin-Key") String key, @PathVariable long id, @RequestBody Routing body) {
        manager.validate(key);
        if (db.update("update staff_members set kitchen_station=? where id=? and active and role='CHEF'",
                body.station()==null ? null : body.station().name(),id) != 1)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    @GetMapping("/{role:chef|waiter}/availability")
    public boolean paused(@PathVariable String role, @RequestHeader("Authorization") String auth) {
        return Boolean.TRUE.equals(db.queryForObject("select coalesce(dispatch_paused,false) from staff_members where id=?", Boolean.class,actor(role,auth)));
    }
    public record Preview(
        WeekPlanner.Rules rules,
        WeekPlanner.Draft approved
    ) {}

    @PostMapping("/admin/roster/preview")
    @org.springframework.transaction.annotation.Transactional
    public WeekPlanner.Draft planWeek(

        @RequestHeader("X-Admin-Key") String key,

        @RequestBody Preview body

    ) {

        manager.validate(key);

        var r=body.rules();

        if(

            r==null ||

            r.day()==null ||

            r.day().isBefore(
                java.time.LocalDate.now(DHAKA)
            ) ||

            r.hours()<8 ||

            r.hours()>168 ||

            r.streak()<1 ||

            r.streak()>7 ||

            r.chefs()<0 ||

            r.waiters()<0 ||

            r.chefs()>20 ||

            r.waiters()>20

        ) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Invalid limits or date"
            );
        }

        var people=db.query(
            "select id,name,role " +
            "from staff_members " +
            "where active " +
            "and role in ('CHEF','WAITER') " +
            "order by id for update",

            (rs,n)->new WeekPlanner.Person(
                rs.getLong(1),
                rs.getString(2),
                rs.getString(3)
            )
        );

        var saved=db.query(
            "select worker,duty_date," +
            "from_ms,to_ms,decision " +
            "from roster_slots " +
            "where duty_date>=? " +
            "and duty_date<? " +
            "order by id for update",

            (rs,n)->new WeekPlanner.Duty(

                rs.getLong(1),

                rs.getDate(2).toLocalDate(),

                java.time.Instant
                    .ofEpochMilli(rs.getLong(3))
                    .atZone(DHAKA)
                    .toLocalTime()
                    .toSecondOfDay()/60,

                java.time.Instant
                    .ofEpochMilli(rs.getLong(4))
                    .atZone(DHAKA)
                    .toLocalTime()
                    .toSecondOfDay()/60,

                rs.getString(5)
            ),

            r.day().minusDays(7),

            r.day().plusDays(14)
        );

        var draft=WeekPlanner.make(
            r,
            people,
            saved,
            System.currentTimeMillis()
        );

        if(body.approved()!=null) {

            if(!draft.equals(body.approved())) {

                throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Preview changed"
                );
            }

            for(var p:draft.picks()) {

                schedule(
                    key,

                    new Plan(

                        p.person().id(),

                        p.day().toString(),

                        java.time.LocalTime
                            .of(p.hour(),0)
                            .toString(),

                        java.time.LocalTime
                            .of(p.hour()+8,0)
                            .toString()
                    )
                );
            }
        }

        return draft;
    }

    public record Slot(
        long id,
        long worker,
        String name,
        String role,
        String day,
        long begin,
        long finish,
        String decision,
        Long arrival
    ) {}

    public record Plan(
        long worker,
        String day,
        String begin,
        String finish
    ) {}

    private static final java.time.ZoneId DHAKA =
        java.time.ZoneId.of("Asia/Dhaka");

    @GetMapping("/{role:admin|chef|waiter}/roster")
    public List<Slot> roster(

        @PathVariable String role,

        @RequestHeader(
            value="Authorization",
            required=false
        ) String token,

        @RequestHeader(
            value="X-Admin-Key",
            required=false
        ) String key,

        @RequestParam String day

    ) {

        long who=0;

        if(role.equals("admin")) {
            manager.validate(key);
        } else {
            who=actor(role,token);
        }

        var d=java.time.LocalDate.parse(day);

        return db.query("""
            select
                r.id,
                r.worker,
                s.name,
                s.role,
                r.duty_date,
                r.from_ms,
                r.to_ms,
                r.decision,

                (
                    select min(p.begin_ms)

                    from shift_periods p

                    where p.worker=r.worker

                    and p.phase='WORK'

                    and p.begin_ms<r.to_ms

                    and (
                        p.end_ms is null
                        or p.end_ms>r.from_ms
                    )
                )

            from roster_slots r

            join staff_members s
                on s.id=r.worker

            where r.duty_date>=?

            and r.duty_date<?

            and (
                ?=0
                or r.worker=?
            )

            order by r.from_ms,s.name

            """,

            (r,n)->new Slot(
                r.getLong(1),
                r.getLong(2),
                r.getString(3),
                r.getString(4),
                r.getDate(5).toString(),
                r.getLong(6),
                r.getLong(7),
                r.getString(8),
                r.getObject(9,Long.class)
            ),

            d,
            d.plusDays(7),
            who,
            who
        );
    }

    @PostMapping("/admin/roster")
    @org.springframework.transaction.annotation.Transactional
    public void schedule(
        @RequestHeader("X-Admin-Key") String key,
        @RequestBody Plan p
    ) {

        manager.validate(key);

        var d=java.time.LocalDate.parse(p.day());

        long a=d.atTime(
            java.time.LocalTime.parse(p.begin())
        )
        .atZone(DHAKA)
        .toInstant()
        .toEpochMilli();

        long b=d.atTime(
            java.time.LocalTime.parse(p.finish())
        )
        .atZone(DHAKA)
        .toInstant()
        .toEpochMilli();

        if(

            db.queryForList(
                "select id from staff_members " +
                "where id=? and active " +
                "and role in ('CHEF','WAITER') " +
                "for update",

                Long.class,
                p.worker()

            ).isEmpty()

            || a<=System.currentTimeMillis()

            || b<=a

            || db.queryForObject(
                "select count(*) from roster_slots " +
                "where worker=? and duty_date=?",

                Long.class,
                p.worker(),
                d

            )>0

        ) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Check shift times and existing roster"
            );
        }

        db.update(
            "insert into roster_slots" +
            "(worker,duty_date,from_ms,to_ms,decision) " +
            "values(?,?,?,?,'PLANNED')",

            p.worker(),
            d,
            a,
            b
        );
    }

    @PostMapping("/{role:admin|chef|waiter}/roster/{id}/{action}")
    public void leaveAction(

        @PathVariable String role,

        @RequestHeader(
            value="Authorization",
            required=false
        ) String token,

        @RequestHeader(
            value="X-Admin-Key",
            required=false
        ) String key,

        @PathVariable long id,

        @PathVariable String action

    ) {

        int changed;

        long now=System.currentTimeMillis();

        if(role.equals("admin")) {

            manager.validate(key);

            if(action.equals("REMOVE")) {

                changed=db.update(
                    "delete from roster_slots " +
                    "where id=? and from_ms>? " +
                    "and decision in ('PLANNED','REJECTED')",

                    id,
                    now
                );

            } else if(

                List.of(
                    "PAID",
                    "UNPAID",
                    "REJECTED"
                ).contains(action)

            ) {

                changed=db.update(
                    "update roster_slots " +
                    "set decision=? " +
                    "where id=? " +
                    "and decision='REQUESTED' " +
                    "and from_ms>?",

                    action,
                    id,
                    now
                );

            } else {

                changed=0;
            }

        } else {

            long who=actor(role,token);

            changed=action.equals("REQUEST")

                ?db.update(
                    "update roster_slots " +
                    "set decision='REQUESTED' " +
                    "where worker=? and id=? " +
                    "and decision='PLANNED' " +
                    "and from_ms>?",

                    who,
                    id,
                    now
                )

                :0;
        }

        if(changed!=1) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Shift no longer eligible"
            );
        }
    }

    public record Period(
        long worker,
        String name,
        String phase,
        long start,
        Long stop
    ) {}

    @GetMapping("/admin/staff/periods")
    public List<Period> periods(
        @RequestHeader("X-Admin-Key") String key,
        @RequestParam String day
    ) {
        manager.validate(key);

        var midnight=java.time.LocalDate
            .parse(day)
            .atStartOfDay(
                java.time.ZoneId.of("Asia/Dhaka")
            );

        return db.query("""
            select
                p.worker,
                s.name,
                p.phase,
                p.begin_ms,
                p.end_ms

            from shift_periods p

            join staff_members s
                on s.id=p.worker

            where p.begin_ms<?

            and (
                p.end_ms is null
                or p.end_ms>?
            )

            order by p.begin_ms,p.id

            """,
            (r,n)->new Period(
                r.getLong(1),
                r.getString(2),
                r.getString(3),
                r.getLong(4),
                r.getObject(5,Long.class)
            ),
            midnight.plusDays(1)
                .toInstant()
                .toEpochMilli(),

            midnight.toInstant()
                .toEpochMilli()
        );
    }

    private String phase(long id) {

        return db.queryForList(
            "select phase from shift_periods " +
            "where worker=? and end_ms is null",
            String.class,
            id
        )
        .stream()
        .findFirst()
        .orElse("OFF");
    }

    @GetMapping("/{role:chef|waiter}/clock")
    public java.util.Map<String,String> clock(
        @PathVariable String role,
        @RequestHeader("Authorization") String auth
    ) {
        return java.util.Map.of(
            "phase",
            phase(actor(role,auth))
        );
    }

    @PostMapping("/{role:chef|waiter}/clock/{action}")
    @org.springframework.transaction.annotation.Transactional
    public void punch(
        @PathVariable String role,
        @RequestHeader("Authorization") String auth,
        @PathVariable String action
    ) {

        long id=actor(role,auth);

        db.queryForObject(
            "select id from staff_members where id=? for update",
            Long.class,
            id
        );

        String next=switch(phase(id)+":"+action) {

            case "OFF:in","BREAK:resume" -> "WORK";

            case "WORK:break" -> "BREAK";

            case "WORK:out","BREAK:out" -> "OFF";

            default -> throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Refresh shift status"
            );
        };

        if(next.equals("WORK")) {

            db.update(
                "update staff_members " +
                "set dispatch_paused=false where id=?",
                id
            );

        } else {

            handover(role,auth);
        }

        long now=System.currentTimeMillis();

        db.update(
            "update shift_periods set end_ms=? " +
            "where worker=? and end_ms is null",
            now,
            id
        );

        if(!next.equals("OFF")) {

            db.update(
                "insert into shift_periods" +
                "(worker,phase,begin_ms) values(?,?,?)",
                id,
                next,
                now
            );
        }
    }

    public record Availability(boolean paused) {}
    @PutMapping("/{role:chef|waiter}/availability")
    @org.springframework.transaction.annotation.Transactional
    public void availability(@PathVariable String role, @RequestHeader("Authorization") String auth, @RequestBody Availability body) {
        long id=actor(role,auth);

        db.queryForObject(
            "select id from staff_members where id=? for update",
            Long.class,
            id
        );

        if(
            !body.paused() &&
            !"WORK".equals(phase(id)) &&
            db.queryForObject(
                "select count(*) from shift_periods where worker=?",
                Long.class,
                id
            )>0
        ) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Clock in first"
            );
        }

        db.update(
            "update staff_members set dispatch_paused=? where id=?",
            body.paused(),
            id
        );
    }
    @PostMapping("/{role:chef|waiter}/handover")
    @org.springframework.transaction.annotation.Transactional
    public void handover(@PathVariable String role, @RequestHeader("Authorization") String auth) {
        long id = actor(role,auth);
        boolean chef = role.equals("chef");
        db.update("update staff_members set dispatch_paused=true where id=?",id);
        String lineOwner = chef ? "task_chef" : "task_waiter";
        String orderOwner = chef ? "assigned_chef_id" : "delivery_waiter_id";
        String states = chef ? "('QUEUED','COOKING')" : "('READY')";
        String legacy = chef ? "('ACCEPTED','PREPARING')" : "('READY')";
        var orders = db.queryForList("select o.id from restaurant_orders o where o.status in ('ACCEPTED','PREPARING','READY') " +
            "and ((o."+orderOwner+"=? and o.status in "+legacy+") or exists (select 1 from order_items i where i.order_id=o.id " +
            "and i."+lineOwner+"=? and i.task_state in "+states+")) order by o.id for update",Long.class,id,id);
        for (long order : orders) {
            db.update("update order_items set "+lineOwner+"=null where order_id=? and "+lineOwner+"=? and task_state in "+states,order,id);
            db.update("update restaurant_orders set "+orderOwner+"=null where id=? and "+orderOwner+"=? and status in "+legacy,order,id);
        }
        if (!chef) {
            db.update(
                "update table_cleaning set waiter_id=null where waiter_id=?",
                id
            );
        }

        if (!chef) db.update("update table_service_requests set assigned_waiter_id=null, acknowledged_at=null where assigned_waiter_id=? and status='OPEN'",id);
    }
    @PatchMapping("/waiter/requests/{id}/acknowledge")
    public void acknowledge(@PathVariable long id, @RequestHeader("Authorization") String auth) {
        if (db.update("update table_service_requests set acknowledged_at=coalesce(acknowledged_at,current_timestamp) where id=? and assigned_waiter_id=? and status='OPEN'",id,actor("waiter",auth))!=1)
            throw new ResponseStatusException(HttpStatus.CONFLICT,"This call is no longer assigned to you.");
    }
    @GetMapping("/{role:chef|waiter}/station-tasks")
    public Board mine(@PathVariable String role, @RequestHeader("Authorization") String auth) {
        return new Board(tasks.board(role, actor(role,auth)), List.of());
    }
    @PatchMapping("/{role:chef|waiter}/station-tasks/{number}/{id}")
    public void progress(@PathVariable String role, @PathVariable String number, @PathVariable long id,
            @RequestHeader("Authorization") String auth, @RequestBody Change body) {
        tasks.progress(number,id,role,actor(role,auth),body.state());
    }
    public record Cleaning(
        int number,
        String job,
        String waiter,
        java.time.Instant since
    ) {}

    @GetMapping("/admin/cleaning")
    public List<Cleaning> adminCleaning(
            @RequestHeader("X-Admin-Key") String key
    ) {
        return cleaning("admin",key,null);
    }

    @GetMapping("/{role:waiter}/cleaning")
    public List<Cleaning> cleaning(
            @PathVariable String role,
            @RequestHeader(
                value="X-Admin-Key",
                required=false
            ) String key,
            @RequestHeader(
                value="Authorization",
                required=false
            ) String token) {

        boolean admin = role.equals("admin");

        if (admin) manager.validate(key);

        long id = admin ? 0 : actor("waiter",token);

        return db.query("""
            select
                t.table_number,
                c.job,
                s.name,
                c.queued_at
            from restaurant_tables t
            left join table_cleaning c
                on c.table_id=t.id
            left join staff_members s
                on s.id=c.waiter_id
            where (t.active or c.job is not null)
            and (cast(? as boolean) or c.waiter_id=?)
            order by c.queued_at nulls last,t.table_number
            """,
            (r,n) -> new Cleaning(
                r.getInt(1),
                r.getString(2),
                r.getString(3),
                r.getTimestamp(4)==null
                    ? null
                    : r.getTimestamp(4).toInstant()
            ),
            admin,id
        );
    }

    @PostMapping("/admin/cleaning/{number}")
    @org.springframework.transaction.annotation.Transactional
    public void requestCleaning(
            @PathVariable int number,
            @RequestHeader("X-Admin-Key") String key) {

        manager.validate(key);

        var ids = db.queryForList(
            "select id from restaurant_tables where active and table_number=? for update",
            Long.class,
            number
        );

        if (ids.isEmpty()) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND
            );
        }

        long id = ids.get(0);

        int added = db.update("""
            insert into table_cleaning(
                table_id,job,queued_at
            )
            select ?,?,current_timestamp
            where not exists (
                select 1 from table_cleaning
                where table_id=?
            )
            and not exists (
                select 1 from reservations
                where table_id=?
                and status='CONFIRMED'
                and checked_in_at is not null
            )
            and not exists (
                select 1 from restaurant_orders
                where table_id=?
                and status in (
                    'PENDING',
                    'ACCEPTED',
                    'PREPARING',
                    'READY',
                    'AWAITING_PAYMENT'
                )
            )
            """,
            id,
            java.util.UUID.randomUUID().toString(),
            id,id,id
        );

        if (added==0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Table busy or already queued."
            );
        }
    }

    @PostMapping("/{role:admin|waiter}/cleaning/{job}/ready")
    public void ready(
            @PathVariable String role,
            @PathVariable String job,
            @RequestHeader(
                value="X-Admin-Key",
                required=false
            ) String key,
            @RequestHeader(
                value="Authorization",
                required=false
            ) String token) {

        boolean admin = role.equals("admin");

        if (admin) manager.validate(key);

        long id = admin ? 0 : actor("waiter",token);

        if (db.update(
                "delete from table_cleaning where job=? and (? or waiter_id=?)",
                job,admin,id
            ) != 1) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Assignment changed."
            );
        }
    }

    private long actor(String role, String auth) {
        return ("chef".equals(role) ? chefs.authenticate(auth) : waiters.authenticate(auth)).chefId();
    }
}
