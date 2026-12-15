package com.khaidai.backend;

import com.khaidai.backend.controller.Floor;
import com.khaidai.backend.controller.Floor.*;
import com.khaidai.backend.entity.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

@org.springframework.boot.test.context.SpringBootTest(
    properties={
        "khaidai.admin.api-key=bill-test",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test"
    }
)
@org.springframework.transaction.annotation.Transactional
class FloorTests {

    @jakarta.persistence.PersistenceContext
    jakarta.persistence.EntityManager em;

    @org.springframework.beans.factory.annotation.Autowired
    Floor api;

    @org.springframework.beans.factory.annotation.Autowired
    com.khaidai.backend.repository.ReservationRepository bookings;

    String key="bill-test";

    Long desk(int n){

        var t=new RestaurantTable(
            n,
            UUID.randomUUID().toString()
        );

        t.setSeatCapacity(3);
        em.persist(t);

        return t.getId();
    }

    Party party(){

        em.flush();
        em.clear();

        return em.createQuery(
            "from WalkIn",
            Party.class
        ).getSingleResult();
    }

    @org.junit.jupiter.api.Test
    void visit(){

        var a=desk(601);
        var b=desk(602);
        var c=desk(603);

        api.update(
            key,
            new Action(
                "join","",0,
                "Test",5,60,List.of()
            )
        );

        var p=party();

        api.update(
            key,
            new Action(
                "seat",p.id,p.revision,
                "",0,0,List.of(a,b)
            )
        );

        p=party();

        assertEquals(
            Set.of(a,b),
            p.seats
        );

        assertEquals(
            1,
            bookings.countOverlapping(
                a,
                p.joined,
                p.untilTime,
                List.of(ReservationStatus.CONFIRMED)
            )
        );

        api.update(
            key,
            new Action(
                "seat",p.id,p.revision,
                "",0,0,List.of(b,c)
            )
        );

        p=party();

        assertEquals(
            Set.of(b,c),
            p.seats
        );

        api.update(
            key,
            new Action(
                "finish",p.id,p.revision,
                "",0,0,List.of()
            )
        );

        em.flush();

        assertTrue(
            api.read(key)
                .get("desks")
                .toString()
                .contains("Cleaning")
        );
    }

    @org.junit.jupiter.api.Test
    void bestFit(){

        var a=desk(604);
        var b=desk(605);

        em.find(
            RestaurantTable.class,b
        ).setSeatCapacity(6);

        api.update(
            key,
            new Action(
                "join","",0,
                "Test",3,60,List.of()
            )
        );

        var p=party();

        api.update(
            key,
            new Action(
                "seat",p.id,p.revision,
                "",0,0,List.of()
            )
        );

        var seated=party();

        assertEquals(
            Set.of(a),
            seated.seats
        );

        var o=new RestaurantOrder(
            "KD-"+UUID.randomUUID(),
            em.find(RestaurantTable.class,a),
            ""
        );

        o.setStatus(OrderStatus.SERVED);
        o.setTotalAmount(java.math.BigDecimal.TEN);

        em.persist(o);
        em.flush();

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->api.update(
                key,
                new Action(
                    "finish",seated.id,
                    seated.revision,
                    "",0,0,List.of()
                )
            )
        );
    }
}
