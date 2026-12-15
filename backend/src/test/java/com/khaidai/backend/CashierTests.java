package com.khaidai.backend;

import com.khaidai.backend.controller.Cashier;
import com.khaidai.backend.controller.Cashier.*;
import com.khaidai.backend.entity.*;

import java.util.*;
import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.boot.test.context.SpringBootTest(
    properties={
        "khaidai.admin.api-key=bill-test",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test"
    }
)

@org.springframework.transaction.annotation.Transactional
class CashierTests {

    @org.junit.jupiter.api.Test
    void auditReview(){

        String d=open();

        api.close(
            key,
            new Move(
                d,
                9800,
                10000,
                "Counted twice"
            )
        );

        var page=api.audit(key,0,true);

        assertEquals(
            1L,
            page.get("pending")
        );

        var event=(Cashier.Event)
            ((List<?>)page.get("rows")).get(0);

        assertEquals(
            -200L,
            event.amount
        );

        api.review(
            key,
            event.id,
            new Review("Verified shortage")
        );

        assertEquals(
            0L,
            api.audit(key,0,true).get("pending")
        );

        assertEquals(
            3,
            ((List<?>)api.audit(
                key,0,false
            ).get("rows")).size()
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->api.review(
                key,
                event.id,
                new Review("Duplicate")
            )
        );
    }

    @org.junit.jupiter.api.Test
    void requireExplanation(){

        String d=open();

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->api.close(
                key,
                new Move(
                    d,
                    9800,
                    10000,
                    "Cash"
                )
            )
        );
    }

    @jakarta.persistence.PersistenceContext
    jakarta.persistence.EntityManager em;

    @org.springframework.beans.factory.annotation.Autowired
    Cashier api;

    @org.springframework.beans.factory.annotation.Autowired
    com.khaidai.backend.service.OrderAdminService admin;

    String key="bill-test";

    String order(RestaurantTable t,int n) {

        var o=new RestaurantOrder(
            "KD-"+UUID.randomUUID(),
            t,
            ""
        );

        o.setStatus(OrderStatus.SERVED);

        o.setTotalAmount(
            BigDecimal.valueOf(n)
        );

        em.persist(o);

        em.flush();

        return o.getOrderNumber();
    }

    String open() {

        api.open(
            key,
            new Move("",10000,0,"")
        );

        return em.createQuery(
            "from Till where active is not null",
            Till.class
        ).getSingleResult().id;
    }

    @org.junit.jupiter.api.Test
    void split() {

        var t=new RestaurantTable(
            529,
            UUID.randomUUID().toString()
        );

        em.persist(t);

        String till=open();

        String a=order(t,800);

        String b=order(t,700);

        assertEquals(
            2,
            ((List<?>)api.read(
                key,
                529
            ).get("checks")).size()
        );

        var bill=api.issue(
            key,
            new Input(
                till,
                List.of(a,b),
                "",
                "",
                10000,
                500,
                1000
            )
        );

        assertEquals(161000,bill.due);

        api.change(
            key,
            bill.id,
            "collect",
            new Move(
                till,
                50000,
                0,
                "Guest 1"
            )
        );

        api.change(
            key,
            bill.id,
            "collect",
            new Move(
                till,
                111000,
                50000,
                "Guest 2"
            )
        );

        em.flush();
        em.clear();

        assertEquals(
            0,
            em.createQuery(
                "select sum(p.amount) from Payment p " +
                "where p.transactionId like :ref",
                BigDecimal.class
            )
            .setParameter(
                "ref",
                "BILL-"+bill.id+"%"
            )
            .getSingleResult()
            .compareTo(
                BigDecimal.valueOf(1610)
            )
        );

        api.change(
            key,
            bill.id,
            "refund",
            new Move(
                till,
                0,
                161000,
                "Returned cash"
            )
        );

        api.close(
            key,
            new Move(
                till,
                10000,
                10000,
                ""
            )
        );

        em.flush();
    }

    @org.junit.jupiter.api.Test
    void noDoubleCollection() {

        var t=new RestaurantTable(
            530,
            UUID.randomUUID().toString()
        );

        em.persist(t);

        String till=open();

        String n=order(t,500);

        api.issue(
            key,
            new Input(
                till,
                List.of(n),
                "",
                "",
                0,0,0
            )
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->admin.markCashPaymentAsPaid(
                n,
                key
            )
        );
    }

    @org.junit.jupiter.api.Test
    void combinedCredit() {

        var t=new RestaurantTable(
            531,
            UUID.randomUUID().toString()
        );

        em.persist(t);

        var r=new Reservation();

        r.setRestaurantTable(t);

        r.setCustomerName("Test");

        r.setCustomerPhone("01700000000");

        r.setPartySize(2);

        r.setDurationMinutes(60);

        r.setStatus(ReservationStatus.CONFIRMED);

        r.setReservationStart(
            java.time.LocalDateTime.now()
                .minusMinutes(5)
        );

        r.setReservationEnd(
            java.time.LocalDateTime.now()
                .plusMinutes(55)
        );

        String ref="KR1234567890123456789012345678";

        r.startDeposit(
            ref,
            java.time.Instant.now()
        );

        r.recordCheckIn(
            java.time.Instant.now()
                .minusSeconds(20)
        );

        em.persist(r);

        em.flush();

        em.createNativeQuery(
            "update reservations " +
            "set deposit_state='PAID' " +
            "where deposit_reference=:r"
        )
        .setParameter("r",ref)
        .executeUpdate();

        String till=open();

        String a=order(t,800);

        String b=order(t,699);

        String c=order(t,1);

        var small=api.issue(
            key,
            new Input(
                till,
                List.of(a,b),
                ref,
                "01700000000",
                0,0,0
            )
        );

        assertEquals(149900,small.due);

        api.change(
            key,
            small.id,
            "void",
            new Move(
                till,
                0,
                0,
                "Regroup"
            )
        );

        em.flush();
        em.clear();

        var bill=api.issue(
            key,
            new Input(
                till,
                List.of(a,b,c),
                ref,
                "01700000000",
                0,0,0
            )
        );

        assertEquals(130000,bill.due);

        api.change(
            key,
            bill.id,
            "collect",
            new Move(
                till,
                130000,
                0,
                "Cash"
            )
        );

        em.flush();

        assertEquals("PAID",bill.state);
    }

    @org.junit.jupiter.api.Test
    void mixed() {

        var t=new RestaurantTable(
            532,
            UUID.randomUUID().toString()
        );

        em.persist(t);

        String till=open();

        String a=order(t,800);

        String b=order(t,700);

        var p=new Payment();

        p.setOrder(
            em.createQuery(
                "from RestaurantOrder where orderNumber=:n",
                RestaurantOrder.class
            )
            .setParameter("n",a)
            .getSingleResult()
        );

        p.setAmount(
            BigDecimal.valueOf(800)
        );

        p.setTransactionId(
            UUID.randomUUID().toString()
        );

        p.setPaymentMethod(
            PaymentMethod.SSLCOMMERZ
        );

        p.setStatus(
            PaymentStatus.PAID
        );

        em.persist(p);

        em.flush();

        var bill=api.issue(
            key,
            new Input(
                till,
                List.of(a,b),
                "",
                "",
                0,0,0
            )
        );

        assertEquals(70000,bill.due);

        var m=new Move(
            till,
            30000,
            0,
            "Guest"
        );

        api.change(
            key,
            bill.id,
            "collect",
            m
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->api.change(
                key,
                bill.id,
                "collect",
                m
            )
        );
    }
}
