package com.khaidai.backend;

import static org.junit.jupiter.api.Assertions.*;

import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.context.request.*;

@org.springframework.boot.test.context.SpringBootTest(
    properties={
        "khaidai.admin.api-key=bill-test",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test"
    }
)
@org.springframework.transaction.annotation.Transactional
class OwnerTests {

    @org.springframework.beans.factory.annotation.Autowired
    OwnerCenter api;

    @jakarta.persistence.PersistenceContext
    jakarta.persistence.EntityManager em;

    @org.junit.jupiter.api.Test
    void lifecycle(){

        var x=new OwnerCenter.Edit(
            "create","north","cashier",10,0,null
        );

        String k=api.edit(
            "bill-test",x
        ).get("secret");

        String t=api.login(k).get("token");

        var u=api.session(t);

        assertEquals("cashier",u.role());

        var req=new org.springframework.mock.web.MockHttpServletRequest();

        req.setAttribute("kd.manager","desk.north");

        var old=RequestContextHolder.getRequestAttributes();

        try{

            RequestContextHolder.setRequestAttributes(
                new ServletRequestAttributes(req)
            );

            OwnerCenter.enforce(em,1000,100,null);

            assertThrows(
                ResponseStatusException.class,
                ()->OwnerCenter.enforce(em,1000,101,null)
            );

            assertThrows(
                ResponseStatusException.class,
                ()->api.read("bill-test")
            );

        }finally{

            RequestContextHolder.setRequestAttributes(old);
        }

        api.edit(
            "bill-test",
            new OwnerCenter.Edit(
                "disable","north","cashier",
                10,u.revision(),null
            )
        );

        assertNull(api.session(t));

        assertThrows(
            ResponseStatusException.class,
            ()->api.login(k)
        );
    }
}
