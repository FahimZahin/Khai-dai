package com.khaidai.backend;

import com.khaidai.backend.controller.*;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.boot.test.context.SpringBootTest(
    properties={
        "khaidai.admin.api-key=bill-test",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test"
    }
)
@org.springframework.transaction.annotation.Transactional
class MenuStudioTests {

    @org.springframework.beans.factory.annotation.Autowired
    MenuStudio api;

    @org.springframework.beans.factory.annotation.Autowired
    org.springframework.jdbc.core.JdbcTemplate db;

    @org.junit.jupiter.api.Test
    void publish(){

        String key = "bill-test";

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> api.list("bad")
        );

        var m = api.list(key).get(0).item();

        var item = new MenuController.MenuItem(
            0,
            "Special",
            "Lunch",
            m.description(),
            java.math.BigDecimal.TEN,
            12,
            m.defaultSpice(),
            m.spiceOptions(),
            m.ingredients(),
            m.allergens(),
            m.addons(),
            m.image(),
            true
        );

        var saved = api.save(
            key,
            new MenuStudio.Edit(0,item)
        );

        assertEquals(
            10,
            MenuStudio.find(
                db,
                saved.item().id()
            ).price().intValueExact()
        );

        assertEquals(
            2,
            api.save(key,saved).rev()
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> api.save(key,saved)
        );
    }
}
