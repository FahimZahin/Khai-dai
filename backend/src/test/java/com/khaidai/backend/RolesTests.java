package com.khaidai.backend;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

import org.springframework.mock.web.*;

class RolesTests {

    @Test
    void restricted() throws Exception {

        var f=new ManagerAccess(

            "root",

            "shift:cashier=ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb"
        );

        for(String action:new String[]{
            "collect",
            "refund",
            "void"
        }){

            var r=new MockHttpServletRequest(
                "POST",
                "/api/admin/cashier/b123/"+action
            );

            r.addHeader(
                "X-Admin-Key",
                "a".repeat(64)
            );

            var s=new MockHttpServletResponse();

            f.doFilter(
                r,
                s,
                (req,res)->{

                    assertEquals(
                        "cashier",
                        req.getAttribute("kd.role")
                    );

                    assertEquals(
                        "shift",
                        req.getAttribute("kd.manager")
                    );
                }
            );

            assertEquals(
                action.equals("collect")
                    ?200
                    :403,
                s.getStatus()
            );
        }
    }

    @Test
    void permissions(){

        assertTrue(
            Roles.allow(
                "accountant",
                "GET",
                "/api/admin/cashier/audit"
            )
        );

        assertFalse(
            Roles.allow(
                "accountant",
                "POST",
                "/api/admin/cashier/review/1"
            )
        );

        assertTrue(
            Roles.allow(
                "inventory",
                "PATCH",
                "/api/admin/inventory/ingredients/7"
            )
        );

        assertFalse(
            Roles.allow(
                "inventory",
                "GET",
                "/api/admin/orders"
            )
        );

        assertTrue(
            Roles.allow(
                "host",
                "POST",
                "/api/admin/floor"
            )
        );

        assertFalse(
            Roles.allow(
                "host",
                "GET",
                "/api/admin/cashier"
            )
        );

        assertThrows(
            IllegalArgumentException.class,
            ()->new ManagerAccess(
                "root",
                "abc:owner="+"a".repeat(64)
            )
        );
    }
}
