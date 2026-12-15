package com.khaidai.backend.controller;

import com.khaidai.backend.repository.TableRepository;
import com.khaidai.backend.service.KitchenStationService;
import jakarta.persistence.*;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@Transactional
@RequestMapping("/api/admin/floor")
@CrossOrigin(originPatterns={
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class Floor {

    @Entity(name="WalkIn")
    @Table(name="walk_ins")
    public static class Party {

        @Id
        public String id;

        @Version
        public long revision;

        public String label;
        public int guests,minutes;
        public LocalDateTime joined,untilTime;

        @ElementCollection(fetch=FetchType.EAGER)
        @CollectionTable(
            name="walk_seats",
            joinColumns=@JoinColumn(name="party_id")
        )
        @Column(name="table_id",unique=true)
        public Set<Long> seats=new HashSet<>();
    }

    public record Desk(
        long id,
        int num,
        int capacity,
        String state,
        LocalDateTime nextAt,
        LocalDateTime bookedUntil,
        boolean busy
    ){}

    public record Action(
        String op,
        String id,
        long revision,
        String label,
        int guests,
        int minutes,
        List<Long> seats
    ){}

    @PersistenceContext
    EntityManager em;

    @org.springframework.beans.factory.annotation.Autowired
    KitchenStationService auth;

    @org.springframework.beans.factory.annotation.Autowired
    TableRepository tables;

    @org.springframework.beans.factory.annotation.Autowired
    JdbcTemplate db;

    static void check(boolean b,String message){
        if(!b) throw new ResponseStatusException(
            HttpStatus.CONFLICT,message
        );
    }

    static LocalDateTime now(){
        return LocalDateTime.now(ZoneId.of("Asia/Dhaka"));
    }

    List<Desk> desks(LocalDateTime time){

        return db.query("""
            select t.id,t.table_number,t.seat_capacity,

            case
                when exists(
                    select 1 from table_cleaning c
                    where c.table_id=t.id
                ) then 'Cleaning'

                when exists(
                    select 1 from walk_seats w
                    where w.table_id=t.id
                ) then 'Walk-in'

                when exists(
                    select 1 from reservations r
                    where r.table_id=t.id
                    and r.status='CONFIRMED'
                    and r.checked_in_at is not null
                ) then 'Checked in'

                when t.active=false then 'Inactive'

                else 'Open'
            end,

            (
                select min(r.reservation_start)
                from reservations r
                where r.table_id=t.id
                and r.status in ('CONFIRMED','PENDING')
                and r.reservation_end>?
            ),

            (
                select max(r.reservation_end)
                from reservations r
                where r.table_id=t.id
                and r.status in ('CONFIRMED','PENDING')
                and (
                    r.checked_in_at is not null
                    or (
                        r.reservation_start<=?
                        and r.reservation_end>?
                    )
                )
            ),

            exists(
                select 1 from table_service_requests s
                where s.table_id=t.id
                and s.status='OPEN'
            )

            or exists(
                select 1 from cash_bills b
                where b.table_no=t.table_number
                and b.state='OPEN'
            )

            or exists(
                select 1 from restaurant_orders o
                where o.table_id=t.id
                and o.status not in ('REJECTED','CANCELLED')
                and (
                    o.status<>'SERVED'
                    or (
                        o.cashier_code is null
                        and not exists(
                            select 1 from payments p
                            where p.order_id=o.id
                            and p.status='PAID'
                        )
                    )
                )
            )

            from restaurant_tables t
            order by t.table_number
            """,

            (r,i)->new Desk(
                r.getLong(1),
                r.getInt(2),
                r.getInt(3),
                r.getString(4),
                r.getObject(5,LocalDateTime.class),
                r.getObject(6,LocalDateTime.class),
                r.getBoolean(7)
            ),

            time,time,time
        );
    }

    @GetMapping
    public Map<String,Object> read(
        @RequestHeader("X-Admin-Key") String key
    ){
        auth.validate(key);

        var time=now();

        return Map.of(
            "time",time,
            "desks",desks(time),
            "parties",
            em.createQuery(
                "from WalkIn order by joined",
                Party.class
            ).getResultList()
        );
    }

    @PostMapping
    public void update(
        @RequestHeader("X-Admin-Key") String key,
        @RequestBody Action a
    ){
        auth.validate(key);

        if("join".equals(a.op)){

            check(
                a.label!=null &&
                !a.label.isBlank() &&
                a.label.length()<=48 &&
                a.guests>0 &&
                a.guests<=100 &&
                a.minutes>=15 &&
                a.minutes<=240,
                "Invalid party"
            );

            Party p=new Party();

            p.id=UUID.randomUUID().toString();
            p.label=a.label.trim();
            p.guests=a.guests;
            p.minutes=a.minutes;
            p.joined=now();

            em.persist(p);
            return;
        }

        Party p=em.find(
            Party.class,
            Objects.requireNonNullElse(a.id,""),
            LockModeType.PESSIMISTIC_WRITE
        );

        check(
            p!=null && p.revision==a.revision,
            "Party changed"
        );

        if("cancel".equals(a.op)){
            check(p.seats.isEmpty(),"Already seated");
            em.remove(p);
            return;
        }

        db.queryForList(
            "select id from restaurant_tables order by id for update"
        );

        var time=now();
        var all=desks(time);

        var end=p.untilTime==null
            ? time.plusMinutes(p.minutes)
            : p.untilTime;

        var chosen=new HashSet<Long>();

        if("finish".equals(a.op)){

            check(!p.seats.isEmpty(),"Not seated");

        }else{

            check(
                "seat".equals(a.op) &&
                end.isAfter(time) &&
                a.seats!=null,
                "Check visit time"
            );

            var free=all.stream()
                .filter(d->
                    !d.busy &&
                    d.capacity>0 &&
                    (
                        d.state.equals("Open") ||
                        p.seats.contains(d.id)
                    ) &&
                    (
                        d.nextAt==null ||
                        !d.nextAt.isBefore(end.plusMinutes(10))
                    )
                ).toList();

            chosen.addAll(a.seats);

            if(chosen.isEmpty()){

                check(
                    p.seats.isEmpty(),
                    "Select destination"
                );

                chosen.add(
                    free.stream()
                        .filter(d->d.capacity>=p.guests)
                        .min(
                            Comparator.comparingInt(
                                Desk::capacity
                            )
                        )
                        .orElseThrow(()->
                            new ResponseStatusException(
                                HttpStatus.CONFLICT,
                                "No single table fits"
                            )
                        ).id
                );
            }

            var selected=free.stream()
                .filter(d->chosen.contains(d.id))
                .toList();

            check(
                selected.size()==chosen.size() &&
                selected.stream()
                    .mapToInt(Desk::capacity)
                    .sum()>=p.guests,
                "Unavailable or too small"
            );
        }

        for(var d:all){

            if(
                p.seats.contains(d.id) &&
                !chosen.contains(d.id)
            ){
                check(
                    !d.busy,
                    "Resolve orders, bills and calls first"
                );

                tables.queueCleaning(
                    d.id,
                    UUID.randomUUID().toString()
                );
            }
        }

        if(chosen.isEmpty()){
            em.remove(p);
        }else{
            p.seats.retainAll(chosen);
            p.seats.addAll(chosen);
            p.untilTime=end;
        }
    }
}
