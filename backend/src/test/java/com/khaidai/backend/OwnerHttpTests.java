package com.khaidai.backend;

import java.net.http.*;

import static org.junit.jupiter.api.Assertions.*;

import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(
    webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties={
        "spring.datasource.url=jdbc:h2:mem:ownerdesk;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE",
        "khaidai.admin.api-key=desk-test",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test"
    }
)
class OwnerHttpTests {

    @org.springframework.boot.test.web.server.LocalServerPort
    int port;

    @org.springframework.beans.factory.annotation.Autowired
    OwnerCenter api;

    HttpResponse<String> get(
        String path,
        String key
    ) throws Exception {

        return HttpClient.newHttpClient().send(

            HttpRequest.newBuilder(
                java.net.URI.create(
                    "http://localhost:"+
                    port+
                    "/api/admin/"+
                    path
                )
            )
            .header("X-Admin-Key",key)
            .build(),

            HttpResponse.BodyHandlers.ofString()
        );
    }

    @org.junit.jupiter.api.Test
    void revoke() throws Exception {

        String owner="desk-test";

        String secret=api.edit(
            owner,
            new OwnerCenter.Edit(
                "create","south","manager",
                10,0,null
            )
        ).get("secret");

        String token=api.login(secret).get("token");

        assertEquals(
            200,
            get("owner",owner).statusCode()
        );

        assertEquals(
            403,
            get("owner",token).statusCode()
        );

        assertTrue(
            get("access",token)
                .body()
                .contains("desk.south")
        );

        api.edit(
            owner,
            new OwnerCenter.Edit(
                "logout",
                "south",
                "manager",
                10,
                api.session(token).revision(),
                null
            )
        );

        assertEquals(
            401,
            get("access",token).statusCode()
        );
    }
}
