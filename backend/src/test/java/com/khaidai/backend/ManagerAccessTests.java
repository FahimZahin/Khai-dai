package com.khaidai.backend;

import java.net.URI;
import java.net.http.*;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(
    webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties={
        "spring.datasource.url=jdbc:h2:mem:kdaccess;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE",
        "khaidai.admin.api-key=test-owner",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test",
        "KHAIDAI_MANAGERS=shift1=ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb"
    }
)
class ManagerAccessTests {

    @LocalServerPort
    int port;

    HttpResponse<String> call(
        String path,
        String key,
        String body
    ) throws Exception {

        var b=HttpRequest.newBuilder(
            URI.create(
                "http://localhost:"+
                port+
                "/api/admin/cashier/"+
                path
            )
        )
        .header("X-Admin-Key",key)
        .header("Content-Type","application/json");

        if(body!=null){

            b.POST(
                HttpRequest.BodyPublishers.ofString(body)
            );
        }

        return HttpClient.newHttpClient().send(
            b.build(),
            HttpResponse.BodyHandlers.ofString()
        );
    }

    @org.junit.jupiter.api.Test
    void access() throws Exception {

        String k="a".repeat(64);

        assertEquals(
            401,
            call(
                "audit",
                "b".repeat(64),
                null
            ).statusCode()
        );

        assertEquals(
            200,
            call(
                "open",
                k,
                "{\"amount\":1500,\"expected\":0,\"note\":\"Cash\"}"
            ).statusCode()
        );

        var r=call(
            "audit",
            "test-owner",
            null
        );

        assertEquals(
            200,
            r.statusCode()
        );

        assertTrue(
            r.body().contains("shift1")
        );

        assertEquals(
            403,
            call(
                "review/1",
                k,
                "{\"note\":\"Checked\"}"
            ).statusCode()
        );
    }
}
