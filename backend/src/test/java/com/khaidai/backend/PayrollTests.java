package com.khaidai.backend;

import com.khaidai.backend.controller.Payroll;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.boot.test.context.SpringBootTest(
    properties={
        "khaidai.admin.api-key=pay-test",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test"
    }
)

@org.springframework.transaction.annotation.Transactional
class PayrollTests {

    @org.junit.jupiter.api.Test
    void separatesDailyOvertime() {

        var s=new Payroll.Sheet();

        s.rate=BigDecimal.valueOf(100);

        s.extra=BigDecimal.valueOf(150);

        var days=List.of(
            9*3600000L,
            7*3600000L
        );

        s.basis="HOURLY";

        Payroll.calculate(s,days);

        assertEquals(
            "1650.00",
            s.amount.toPlainString()
        );

        s.basis="MONTHLY";

        Payroll.calculate(s,days);

        assertEquals(
            "250.00",
            s.amount.toPlainString()
        );
    }

    @org.springframework.beans.factory.annotation.Autowired
    Payroll payroll;

    @jakarta.persistence.PersistenceContext
    jakarta.persistence.EntityManager em;

    @org.junit.jupiter.api.Test
    void lockPayment() {

        var worker=new com.khaidai.backend.entity.StaffMember(
            "Test",
            com.khaidai.backend.entity.StaffRole.CHEF,
            "01700000000"
        );

        em.persist(worker);

        em.flush();

        var rate=new BigDecimal("100.00");

        payroll.save(
            "pay-test",
            worker.getId(),
            "2020-01",
            new Payroll.Change(
                "MONTHLY",
                rate,
                rate,
                0,
                null,
                false
            )
        );

        em.flush();
        em.clear();

        var pay=new Payroll.Change(
            null,
            null,
            null,
            1,
            rate,
            true
        );

        payroll.save(
            "pay-test",
            worker.getId(),
            "2020-01",
            pay
        );

        em.flush();
        em.clear();

        assertTrue(
            payroll.list(
                "pay-test",
                "2020-01"
            )
            .stream()
            .anyMatch(r->
                r.id()==worker.getId() &&
                r.sheet().paidAt!=null
            )
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->payroll.save(
                "pay-test",
                worker.getId(),
                "2020-01",
                pay
            )
        );
    }
}
