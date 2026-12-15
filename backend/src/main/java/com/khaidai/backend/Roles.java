package com.khaidai.backend;

import com.khaidai.backend.service.KitchenStationService;
import jakarta.servlet.http.HttpServletRequest;

import java.util.*;

import org.springframework.web.bind.annotation.*;

@RestController
@CrossOrigin(originPatterns={
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class Roles {

    private final KitchenStationService auth;

    public Roles(KitchenStationService auth){
        this.auth=auth;
    }

    static String[] parse(
        String item,
        Map<String,String> roles
    ){

        String[] parts=item.split("=",-1);

        String[] pair=parts[0].split(":",-1);

        String role=pair.length==1
            ?"manager"
            :pair[1];

        if(
            pair.length>2 ||
            !Set.of(
                "manager",
                "cashier",
                "accountant",
                "inventory",
                "host"
            ).contains(role)
        ){
            throw new IllegalArgumentException(
                "Invalid manager role"
            );
        }

        roles.put(pair[0],role);

        parts[0]=pair[0];

        return parts;
    }

    static boolean allow(
        String role,
        String method,
        String uri
    ){

        boolean get="GET".equals(method);

        boolean post="POST".equals(method);

        if(
            get &&
            uri.equals("/api/admin/access")
        ){
            return true;
        }

        return switch(role){

            case "manager" -> true;

            case "cashier" ->

                get &&
                uri.equals("/api/admin/cashier")

                ||

                post &&
                uri.matches(
                    "/api/admin/cashier/(open|close|bill|[a-zA-Z0-9_-]+/collect)"
                );

            case "accountant" ->

                get &&
                Set.of(
                    "/api/admin/cashier/audit",
                    "/api/admin/analytics"
                ).contains(uri);

            case "inventory" ->

                get &&
                uri.equals("/api/admin/inventory")

                ||

                post &&
                uri.matches(
                    "/api/admin/inventory/ingredients(/[0-9]+/movements)?"
                )

                ||

                "PATCH".equals(method) &&
                uri.matches(
                    "/api/admin/inventory/ingredients/[0-9]+"
                );

            case "host" ->

                (get||post) &&
                uri.equals("/api/admin/floor");

            default -> false;
        };
    }

    @GetMapping("/api/admin/access")
    public Map<String,String> access(

        @RequestHeader("X-Admin-Key")
        String key,

        HttpServletRequest req

    ){

        auth.validate(key);

        return Map.of(

            "name",
            ManagerAccess.actor(),

            "role",
            Objects.toString(
                req.getAttribute("kd.role"),
                "owner"
            )
        );
    }
}
