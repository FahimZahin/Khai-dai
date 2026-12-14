package com.khaidai.backend.controller;

import com.khaidai.backend.service.KitchenStationService;

import jakarta.persistence.*;

import java.time.*;
import java.math.*;
import java.util.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/admin/staff/payroll")
@CrossOrigin(originPatterns={
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class Payroll {

    @Entity
    @Table(name="pay_sheets")
    public static class Sheet {

        @Id
        public String code;

        public String basis;
        public String employee;

        @Column(precision=18,scale=2)
        public BigDecimal rate;

        @Column(precision=18,scale=2)
        public BigDecimal extra;

        @Column(precision=18,scale=2)
        public BigDecimal amount;

        public long regularMs;
        public long extraMs;
        public long revision;

        public Long paidAt;

        @Transient
        public int paidLeave;

        @Transient
        public int unpaidLeave;
    }

    public record Change(
        String basis,
        BigDecimal rate,
        BigDecimal extra,
        long revision,
        BigDecimal expected,
        boolean paid
    ) {}

    public record Row(
        long id,
        String name,
        String role,
        Sheet sheet,
        boolean unfinished,
        long completed,
        Double averageMinutes
    ) {}

    private final JdbcTemplate db;

    private final KitchenStationService auth;

    @PersistenceContext
    EntityManager em;

    public Payroll(
        JdbcTemplate db,
        KitchenStationService auth
    ) {
        this.db=db;
        this.auth=auth;
    }

    static final ZoneId Z=ZoneId.of("Asia/Dhaka");

    static long start(YearMonth m) {

        return m.atDay(1)
            .atStartOfDay(Z)
            .toInstant()
            .toEpochMilli();
    }

    static void check(boolean ok) {

        if(!ok) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Check rates, month, open shifts and latest revision"
            );
        }
    }

    public static void calculate(
        Sheet s,
        Collection<Long> days
    ) {

        s.regularMs=0;
        s.extraMs=0;

        for(long ms:days) {

            s.regularMs+=Math.min(
                ms,
                28800000L
            );

            s.extraMs+=Math.max(
                0,
                ms-28800000L
            );
        }

        BigDecimal base=s.rate.multiply(
            BigDecimal.valueOf(
                "MONTHLY".equals(s.basis)
                    ?3600000
                    :s.regularMs
            )
        );

        s.amount=base.add(
            s.extra.multiply(
                BigDecimal.valueOf(s.extraMs)
            )
        ).divide(
            BigDecimal.valueOf(3600000),
            2,
            RoundingMode.HALF_UP
        );
    }

    private Row row(
        long id,
        String name,
        String role,
        YearMonth m
    ) {

        long a=start(m);

        long b=start(m.plusMonths(1));

        String code=id+"-"+m;

        Sheet s=em.find(Sheet.class,code);

        if(s==null) {

            s=new Sheet();

            s.code=code;
            s.employee=name;
            s.basis="HOURLY";

            s.rate=BigDecimal.ZERO;
            s.extra=BigDecimal.ZERO;
        }

        boolean open=false;

        if(s.paidAt==null) {

            Map<Long,Long> days=new HashMap<>();

            for(var p:db.query(
                "select begin_ms,end_ms " +
                "from shift_periods " +
                "where worker=? " +
                "and phase='WORK' " +
                "and begin_ms<? " +
                "and (end_ms>? or end_ms is null)",

                (r,n)->new Long[]{
                    r.getLong(1),
                    r.getObject(2,Long.class)
                },

                id,b,a
            )) {

                if(p[1]==null) {

                    open=true;
                    continue;
                }

                long t=Math.max(a,p[0]);

                long end=Math.min(b,p[1]);

                while(t<end) {

                    long day=(t-a)/86400000;

                    long next=Math.min(
                        end,
                        a+(day+1)*86400000
                    );

                    days.merge(
                        day,
                        next-t,
                        Long::sum
                    );

                    t=next;
                }
            }

            calculate(s,days.values());
        }

        var leave=db.queryForObject(
            "select " +
            "count(case when decision='PAID' then 1 end)," +
            "count(case when decision='UNPAID' then 1 end) " +
            "from roster_slots " +
            "where worker=? " +
            "and from_ms>=? " +
            "and from_ms<?",

            (rs,n)->new int[]{
                rs.getInt(1),
                rs.getInt(2)
            },

            id,
            a,
            b
        );

        s.paidLeave=leave[0];
        s.unpaidLeave=leave[1];

        String sql="CHEF".equals(role)
            ? """
                select
                    count(*),
                    avg(
                        extract(epoch from pickup_since)
                        -extract(epoch from cook_started)
                    )/60.0

                from order_items

                where task_chef=?

                and pickup_since>=?
                and pickup_since<?

                and pickup_since>=cook_started

                and task_state in ('READY','SERVED')
                """
            : """
                select
                    count(*),
                    avg(
                        extract(epoch from acknowledged_at)
                        -extract(epoch from created_at)
                    )/60.0

                from table_service_requests

                where assigned_waiter_id=?

                and completed_at>=?
                and completed_at<?

                and status='COMPLETED'
                """;

        var stats=db.queryForObject(
            sql,

            (r,n)->new Number[]{
                r.getLong(1),
                (Number)r.getObject(2)
            },

            id,
            new java.sql.Timestamp(a),
            new java.sql.Timestamp(b)
        );

        return new Row(
            id,
            name,
            role,
            s,
            open,
            stats[0].longValue(),
            stats[1]==null
                ?null
                :stats[1].doubleValue()
        );
    }

    @GetMapping
    @Transactional(readOnly=true)
    public List<Row> list(
        @RequestHeader("X-Admin-Key") String key,
        @RequestParam String month
    ) {

        auth.validate(key);

        var m=YearMonth.parse(month);

        return db.queryForList(
            "select id,name,role " +
            "from staff_members " +
            "where role in ('CHEF','WAITER') " +
            "order by name,id"
        )
        .stream()
        .map(p->row(
            ((Number)p.get("id")).longValue(),
            (String)p.get("name"),
            (String)p.get("role"),
            m
        ))
        .toList();
    }

    @PostMapping("/{id}")
    @Transactional
    public void save(
        @RequestHeader("X-Admin-Key") String key,
        @PathVariable long id,
        @RequestParam String month,
        @RequestBody Change c
    ) {

        auth.validate(key);

        var m=YearMonth.parse(month);

        var p=db.queryForMap(
            "select name,role from staff_members " +
            "where id=? for update",
            id
        );

        var r=row(
            id,
            (String)p.get("name"),
            (String)p.get("role"),
            m
        );

        Sheet s=r.sheet();

        check(
            s.paidAt==null &&
            s.revision==c.revision()
        );

        if(c.paid()) {

            check(
                m.isBefore(YearMonth.now(Z)) &&
                !r.unfinished() &&
                s.revision>0 &&
                s.amount.signum()>0 &&
                c.expected()!=null &&
                s.amount.compareTo(c.expected())==0
            );

            s.paidAt=System.currentTimeMillis();

        } else {

            check(
                "MONTHLY".equals(c.basis()) ||
                "HOURLY".equals(c.basis())
            );

            for(var v:new BigDecimal[]{
                c.rate(),
                c.extra()
            }) {

                check(
                    v!=null &&
                    v.signum()>=0 &&
                    v.scale()<=2 &&
                    v.compareTo(
                        BigDecimal.valueOf(100000000)
                    )<=0
                );
            }

            check(c.rate().signum()>0);

            s.basis=c.basis();
            s.rate=c.rate();
            s.extra=c.extra();
        }

        s.employee=r.name();
        s.revision++;

        em.merge(s);

        if(!c.paid()) {
            row(id,r.name(),r.role(),m);
        }
    }
}
