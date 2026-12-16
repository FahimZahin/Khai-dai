package com.khaidai.backend.controller;

import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.*;
import com.khaidai.backend.service.KitchenStationService;

import jakarta.persistence.*;

import java.math.*;
import java.util.*;

import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/admin/cashier")
@CrossOrigin(originPatterns={
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
@Transactional
public class Cashier {

    @Entity(name="CashAudit")
    @Table(name="cash_audit")
    @org.hibernate.annotations.Immutable
    public static class Event {

        public String operatorName;

        @Id
        @GeneratedValue(
            strategy=GenerationType.IDENTITY
        )
        public Long id;

        public long stamp;
        public long amount;
        public long discount;

        public String kind;
        public String drawer;
        public String billId;
        public String reason;
        public String flag;

        public int tableNo;

        @Column(unique=true)
        public Long reviewOf;
    }

    void logEvent(
        String kind,
        String drawer,
        Bill b,
        long amount,
        String reason,
        String flag,
        Long review
    ){

        Event e=new Event();

        e.stamp=System.currentTimeMillis();

        e.operatorName=
            com.khaidai.backend.ManagerAccess.actor();
        e.kind=kind;
        e.drawer=drawer;
        e.amount=amount;
        e.reason=reason;
        e.flag=flag;
        e.reviewOf=review;

        if(b!=null){

            e.billId=b.id;
            e.tableNo=b.tableNo;
            e.discount=b.discount;
        }

        em.persist(e);
    }

    static boolean explained(String s){

        return s!=null &&
            !s.isBlank() &&
            s.length()<=150 &&
            !"Cash".equalsIgnoreCase(s.strip());
    }

    @GetMapping("/audit")
    public Map<String,Object> audit(

        @RequestHeader("X-Admin-Key")
        String key,

        @RequestParam(defaultValue="0")
        long before,

        @RequestParam(defaultValue="false")
        boolean pending

    ){

        auth.validate(key);

        String open=
            " e.flag is not null "+
            "and not exists ("+
            "select r.id from CashAudit r "+
            "where r.reviewOf=e.id)";

        var rows=em.createQuery(

            "from CashAudit e "+
            "where (:cursor=0 or e.id<:cursor)"+
            (pending?" and "+open:"")+
            " order by e.id desc",

            Event.class

        )
        .setParameter("cursor",before)
        .setMaxResults(51)
        .getResultList();

        return Map.of(

            "rows",
            rows.stream().limit(50).toList(),

            "more",
            rows.size()>50,

            "pending",
            em.createQuery(
                "select count(e) from CashAudit e where"+
                open,
                Long.class
            ).getSingleResult()
        );
    }

    public record Review(String note){}

    @PostMapping("/review/{eventId}")
    public void review(

        @RequestHeader("X-Admin-Key")
        String key,

        @PathVariable
        long eventId,

        @RequestBody
        Review input

    ){

        auth.validate(key);

        if(
            !"owner".equals(
                com.khaidai.backend.ManagerAccess.actor()
            )
        ){
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Owner review required"
            );
        }

        var e=em.find(
            Event.class,
            eventId,
            LockModeType.PESSIMISTIC_WRITE
        );

        ok(
            e!=null &&
            e.flag!=null &&
            explained(input.note)
        );

        ok(
            em.createQuery(

                "select count(r) from CashAudit r "+
                "where r.reviewOf=:i",

                Long.class
            )
            .setParameter("i",eventId)
            .getSingleResult()==0
        );

        logEvent(
            "REVIEW",
            e.drawer,
            null,
            0,
            input.note.strip(),
            null,
            eventId
        );
    }

    @Entity(name="Till")
    @Table(name="cash_tills")
    public static class Till {

        @Id
        public String id;

        @Column(unique=true)
        public String active;

        public long opened;
        public long opening;
        public long expected;
        public long counted;
        public long closed;
    }

    @Entity(name="TabBill")
    @Table(name="cash_bills")
    public static class Bill {

        @Id
        public String id;

        public String state;
        public String claim;
        public String reason;

        @Column(length=3000)
        public String numbers;

        @Column(columnDefinition="text")
        public String details;

        public int tableNo;

        public long created;
        public long food;
        public long credit;
        public long discount;
        public long vat;
        public long service;
        public long online;
        public long due;
        public long cash;
    }

    @Entity(name="TillEntry")
    @Table(name="cash_entries")
    public static class Entry {

        @Id
        public String id;

        public String till;
        public String bill;
        public String note;

        public long amount;
        public long posted;
    }

    public record Input(
        String till,
        List<String> numbers,
        String reference,
        String phone,
        long discount,
        int vat,
        int service
    ) {}

    public record Move(
        String till,
        long amount,
        long expected,
        String note
    ) {}

    public record Check(
        String number,
        int tableNo,
        long created,
        long total,
        boolean online,
        String details
    ) {}

    @PersistenceContext
    EntityManager em;

    private final KitchenStationService auth;

    private final OrderRepository orders;

    private final PaymentRepository payments;

    public Cashier(
        KitchenStationService a,
        OrderRepository o,
        PaymentRepository p
    ) {
        auth=a;
        orders=o;
        payments=p;
    }

    static void ok(boolean yes) {

        if(!yes) {

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Refresh and verify bill, amount or drawer"
            );
        }
    }

    static long cents(BigDecimal n) {

        return n.movePointRight(2)
            .longValueExact();
    }

    static BigDecimal bdt(long n) {

        return BigDecimal.valueOf(n,2);
    }

    static String uid() {

        return UUID.randomUUID().toString();
    }

    static long fee(long n,int bp) {

        ok(bp>=0 && bp<=10000);

        return (n*bp+5000)/10000;
    }

    private Till till(String id) {

        Till t=em.find(
            Till.class,
            id,
            LockModeType.PESSIMISTIC_WRITE
        );

        ok(t!=null && t.active!=null);

        return t;
    }

    @GetMapping
    public Map<String,Object> read(

        @RequestHeader("X-Admin-Key")
        String key,

        @RequestParam(defaultValue="0")
        int table

    ) {

        auth.validate(key);

        var checks=new ArrayList<Check>();

        if(table>0) {

            for(var o:em.createQuery(
                "select o from RestaurantOrder o " +
                "where o.restaurantTable.tableNumber=:t " +
                "and o.status=:s " +
                "and o.cashierCode is null " +
                "order by o.createdAt desc",
                RestaurantOrder.class
            )
            .setParameter("t",table)
            .setParameter("s",OrderStatus.SERVED)
            .getResultList()) {

                var ps=payments
                    .findAllByOrder_IdOrderByCreatedAtDesc(
                        o.getId()
                    );

                if(eligible(o,ps)) {

                    checks.add(
                        new Check(
                            o.getOrderNumber(),
                            table,
                            o.getCreatedAt().toEpochMilli(),
                            cents(o.getTotalAmount()),
                            !ps.isEmpty(),
                            lines(o)
                        )
                    );
                }
            }
        }

        return Map.of(

            "checks",
            checks,

            "tills",
            em.createQuery(
                "from Till order by opened desc",
                Till.class
            )
            .setMaxResults(30)
            .getResultList(),

            "bills",
            em.createQuery(
                "from TabBill b " +
                "where (:t=0 or b.tableNo=:t) " +
                "order by case when b.state='OPEN' " +
                "then 0 else 1 end,b.created desc",
                Bill.class
            )
            .setParameter("t",table)
            .setMaxResults(150)
            .getResultList(),

            "entries",
            em.createQuery(
                "from TillEntry order by posted desc",
                Entry.class
            )
            .setMaxResults(200)
            .getResultList()
        );
    }

    static boolean eligible(
        RestaurantOrder o,
        List<Payment> ps
    ) {

        return ps.isEmpty() || (

            ps.size()==1 &&

            ps.get(0).getStatus()==PaymentStatus.PAID &&

            ps.get(0).getPaymentMethod()==
                PaymentMethod.SSLCOMMERZ &&

            "BDT".equals(
                ps.get(0).getCurrency()
            ) &&

            ps.get(0).getAmount()
                .compareTo(
                    o.getTotalAmount()
                )==0
        );
    }

    static String lines(RestaurantOrder o) {

        var text=new StringBuilder();

        for(var i:o.getItems()) {

            text.append(

                i.getQuantity()+
                " x "+
                i.getFoodName()+
                "  BDT "+
                i.getLineTotal()+
                "\n"
            );
        }

        return text.toString();
    }

    // OPEN CASH DRAWER

    @PostMapping("/open")
    public void open(

        @RequestHeader("X-Admin-Key")
        String key,

        @RequestBody Move m

    ) {

        auth.validate(key);

        ok(
            m.amount>=0 &&
            m.amount<=10000000000L
        );

        Till t=new Till();

        t.id=uid();

        t.opened=System.currentTimeMillis();

        t.active="OPEN";

        t.opening=t.expected=m.amount;

        em.persist(t);

        logEvent(
            "OPEN",
            t.id,
            null,
            t.opening,
            null,
            null,
            null
        );
    }

    // CLOSE AND RECONCILE DRAWER

    @PostMapping("/close")
    public void close(

        @RequestHeader("X-Admin-Key")
        String key,

        @RequestBody Move m

    ) {

        auth.validate(key);

        Till t=till(m.till);

        ok(
            m.amount>=0 &&
            m.amount<=10000000000L &&
            m.expected==t.expected
        );

        t.active=null;

        t.counted=m.amount;

        t.closed=System.currentTimeMillis();

        long gap=t.counted-t.expected;

        ok(
            gap==0 ||
            explained(m.note)
        );

        logEvent(
            "CLOSE",
            t.id,
            null,
            gap,
            gap==0?null:m.note,
            gap==0?null:"Drawer variance",
            null
        );
    }

    // COMBINED TABLE BILL

    @PostMapping("/bill")
    public Bill issue(

        @RequestHeader("X-Admin-Key")
        String key,

        @RequestBody Input x

    ) {

        auth.validate(key);

        till(x.till);

        ok(
            x.numbers!=null &&
            !x.numbers.isEmpty() &&
            x.numbers.size()<=40 &&
            new HashSet<>(x.numbers).size()
                ==x.numbers.size()
        );

        Bill b=new Bill();

        b.id=uid();

        b.state="OPEN";

        b.created=System.currentTimeMillis();

        b.details="";

        b.numbers=String.join(
            ",",
            new TreeSet<>(x.numbers)
        );

        RestaurantOrder first=null;

        long earliest=Long.MAX_VALUE;

        long latest=0;

        for(String number:new TreeSet<>(x.numbers)) {

            var o=orders
                .findByOrderNumberForUpdate(number)
                .orElseThrow();

            ok(
                o.cashierCode==null &&
                o.getStatus()==OrderStatus.SERVED &&
                o.tableNumber()!=null
            );

            if(first==null) {

                first=o;

                b.tableNo=o.tableNumber();
            }

            ok(o.tableNumber()==b.tableNo);

            var ps=payments
                .findAllByOrder_IdOrderByCreatedAtDesc(
                    o.getId()
                );

            ok(eligible(o,ps));

            long amount=cents(
                o.getTotalAmount()
            );

            long credit=cents(
                o.getReservationCredit()
            );

            ok(amount>0 && credit>=0);

            b.food+=amount+credit;

            b.credit+=credit;

            if(!ps.isEmpty()) {

                b.online+=amount;
            }

            latest=Math.max(
                latest,
                o.getCreatedAt().toEpochMilli()
            );

            earliest=Math.min(
                earliest,
                o.getCreatedAt().toEpochMilli()
            );

            b.details+=number+"\n"+lines(o);

            o.cashierCode=b.id;
        }

        ok(
            b.credit==0 ||
            b.credit==20000
        );

        // APPLY A VERIFIED DEPOSIT ONCE

        if(

            b.credit==0 &&

            b.food>=150000 &&

            x.reference!=null &&

            !x.reference.isBlank()

        ) {

            b.claim=first.getOrderNumber();

            int hit=em.createNativeQuery("""
                update reservations

                set deposit_credit_order_number=:n

                where table_id=:t

                and deposit_reference=:ref

                and customer_phone=:phone

                and status='CONFIRMED'

                and checked_in_at is not null

                and checked_in_at<=:earliest

                and reservation_end>:latest

                and deposit_state='PAID'

                and deposit_amount=200

                and deposit_credit_order_number is null
                """)

                .setParameter(
                    "n",
                    b.claim
                )

                .setParameter(
                    "t",
                    first.getRestaurantTable().getId()
                )

                .setParameter(
                    "ref",
                    x.reference.trim()
                )

                .setParameter(
                    "phone",
                    x.phone==null?"":x.phone.trim()
                )

                .setParameter(
                    "latest",
                    java.time.LocalDateTime.ofInstant(
                        java.time.Instant.ofEpochMilli(latest),
                        java.time.ZoneId.systemDefault()
                    )
                )

                .setParameter(
                    "earliest",
                    new java.sql.Timestamp(earliest)
                )

                .executeUpdate();

            ok(hit==1);

            b.credit=20000;
        }

        // DISCOUNT, VAT AND SERVICE CHARGE

        ok(
            x.discount>=0 &&
            x.discount<=b.food-b.credit
        );

        b.discount=x.discount;

        com.khaidai.backend.OwnerCenter.enforce(
            em,b.food,x.discount,null
        );

        long base=b.food-b.discount;

        b.vat=fee(base,x.vat);

        b.service=fee(base,x.service);

        b.due=
            base+
            b.vat+
            b.service-
            b.credit-
            b.online;

        ok(
            b.due>=0 &&
            b.due<=9999999999L &&
            (
                b.due==0 ||
                b.online<b.food-b.credit
            )
        );

        if(b.due==0) {

            ok(
                b.online>0 &&
                b.food-b.credit==b.online &&
                b.discount+b.vat+b.service==0
            );

            b.state="PAID";
        }

        em.persist(b);

        logEvent(
            "BILL",
            x.till,
            b,
            b.due,
            null,
            b.discount>0 && b.discount*5>=b.food
                ?"High discount"
                :null,
            null
        );

        return b;
    }

    // COLLECT, VOID OR REFUND

    @PostMapping("/{id}/{action}")
    public void change(

        @RequestHeader("X-Admin-Key")
        String key,

        @PathVariable String id,

        @PathVariable String action,

        @RequestBody Move m

    ) {

        auth.validate(key);

        Till t=till(m.till);

        Bill b=em.find(
            Bill.class,
            id,
            LockModeType.PESSIMISTIC_WRITE
        );

        ok(
            b!=null &&
            b.cash==m.expected &&
            m.note!=null &&
            m.note.length()<=150
        );

        Entry e=new Entry();

        e.id=uid();

        e.till=t.id;

        e.bill=id;

        e.note=m.note;

        e.posted=System.currentTimeMillis();

        if(action.equals("collect")) {

            ok(
                b.state.equals("OPEN") &&
                m.amount>0 &&
                m.amount<=b.due-b.cash
            );

            b.cash+=m.amount;

            e.amount=m.amount;

            // Post final cash payments to existing payment system.

            if(b.cash==b.due) {

                b.state="PAID";

                long left=b.cash;

                long weight=
                    b.food-
                    b.credit-
                    b.online+
                    (b.claim==null?0:20000);

                for(String n:b.numbers.split(",")) {

                    var o=orders
                        .findByOrderNumberForUpdate(n)
                        .orElseThrow();

                    ok(id.equals(o.cashierCode));

                    var ps=payments
                        .findAllByOrder_IdOrderByCreatedAtDesc(
                            o.getId()
                        );

                    ok(eligible(o,ps));

                    if(!ps.isEmpty()) {
                        continue;
                    }

                    long w=cents(
                        o.getTotalAmount()
                    );

                    long share=BigDecimal
                        .valueOf(left)
                        .multiply(
                            BigDecimal.valueOf(w)
                        )
                        .divide(
                            BigDecimal.valueOf(weight),
                            0,
                            RoundingMode.HALF_UP
                        )
                        .longValueExact();

                    left-=share;

                    weight-=w;

                    Payment p=new Payment();

                    p.setOrder(o);

                    p.setTransactionId(
                        "BILL-"+id+"-"+o.getId()
                    );

                    p.setPaymentMethod(
                        PaymentMethod.CASH
                    );

                    p.setAmount(
                        bdt(share)
                    );

                    p.setStatus(
                        PaymentStatus.PAID
                    );

                    payments.save(p);
                }

                ok(left==0);
            }

        } else {

            ok(
                !m.note.isBlank() &&
                t.expected>=b.cash
            );

            if(action.equals("void")) {

                ok(
                    b.state.equals("OPEN")
                );

                em.createQuery(
                    "update RestaurantOrder o " +
                    "set o.cashierCode=null " +
                    "where o.cashierCode=:id"
                )
                .setParameter("id",id)
                .executeUpdate();

                if(b.claim!=null) {

                    em.createNativeQuery(
                        "update reservations " +
                        "set deposit_credit_order_number=null " +
                        "where deposit_credit_order_number=:n"
                    )
                    .setParameter("n",b.claim)
                    .executeUpdate();
                }

                b.state="VOID";

            } else {

                ok(
                    action.equals("refund") &&
                    b.state.equals("PAID") &&
                    b.online==0 &&
                    b.cash>0
                );

                for(String n:b.numbers.split(",")) {

                    var o=orders
                        .findByOrderNumberForUpdate(n)
                        .orElseThrow();

                    var ps=payments
                        .findAllByOrder_IdOrderByCreatedAtDesc(
                            o.getId()
                        );

                    ok(
                        ps.size()==1 &&
                        ps.get(0)
                            .getTransactionId()
                            .equals(
                                "BILL-"+id+"-"+o.getId()
                            )
                    );

                    ps.get(0).setStatus(
                        PaymentStatus.REFUNDED
                    );
                }

                com.khaidai.backend.OwnerCenter.enforce(
                    em,0,0,b.id
                );

                b.state="REFUNDED";
            }

            b.reason=m.note;

            e.amount=-b.cash;
        }

        t.expected+=e.amount;

        em.persist(e);

        logEvent(
            action.toUpperCase(Locale.ROOT),
            t.id,
            b,
            e.amount,
            b.reason,
            action.equals("collect")
                ?null
                :"Reversal",
            null
        );
    }
}
