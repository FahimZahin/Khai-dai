package com.khaidai.backend;

import com.khaidai.backend.entity.RestaurantTable;
import com.khaidai.backend.repository.TableRepository;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "spring.datasource.url=jdbc:h2:mem:food_credit_http;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "khaidai.admin.api-key=availability-test-key",
        "sslcommerz.store-id=test",
        "sslcommerz.store-password=test",
        "sslcommerz.base-url=http://127.0.0.1:1",
        "sslcommerz.callback-base-url=http://localhost",
        "sslcommerz.frontend-base-url=http://localhost"
    }
)
class ReservationFoodCreditTests {
    @LocalServerPort int port;
    @Autowired JdbcTemplate db;
    @Autowired TableRepository tables;

    private final HttpClient client = HttpClient.newHttpClient();
    private final String token = UUID.randomUUID().toString();
    private final String reference =
        "KR" + UUID.randomUUID().toString().replace("-", "").substring(0, 28);
    private final String phone = "01700000001";

    @Test
    void creditRequiresEligibleSubtotalAndCorrectBookingAndCanBeUsedOnce() throws Exception {
        RestaurantTable table = tables.saveAndFlush(new RestaurantTable(99, token));
        LocalDateTime now = LocalDateTime.now();

        // A verified sandbox fixture isolates food-credit behavior from the gateway.
        db.update("""
            insert into reservations
                (table_id, customer_name, customer_phone, party_size,
                 reservation_start, reservation_end, duration_minutes, status,
                 created_at, updated_at, deposit_reference, deposit_amount, deposit_state)
            values (?, ?, ?, ?, ?, ?, ?, ?, current_timestamp, current_timestamp, ?, ?, ?)
            """, table.getId(), "Credit test", phone, 2,
            now.minusMinutes(10), now.plusMinutes(50), 60, "CONFIRMED",
            reference, new BigDecimal("200.00"), "PAID");

        assertManagerCreditOrder(null);

        // Four servings at 320 + boiled egg 25 + raita 30 = exactly 1,500.
        String boundaryAddons = """
            [{"id":"boiled-egg"},{"id":"raita"}]
            """.trim();
        var below = post(4, "[]", reference, phone);
        expectCreated(below);
        assertReceipt(below.body(), "1280", "0", "1280");
        assertNull(claimedOrder());

        expectStatus(post(5, "[]", reference, "01700000002"), 409);
        assertNull(claimedOrder());

        HttpResponse<String> paid = post(4, boundaryAddons, reference, phone);
        expectCreated(paid);
        String orderNumber = claimedOrder();
        assertNotNull(orderNumber, "The reservation must record the order that used the credit");
        assertTrue(paid.body().contains(orderNumber), "The API must return the credited order");
        assertReceipt(paid.body(), "1500", "200", "1300");
        assertReceipt(readOrder(orderNumber), "1500", "200", "1300");
        assertMoney("1300.00", orderNumber, "total_amount");
        assertMoney("200.00", orderNumber, "reservation_credit");
        assertManagerCreditOrder(orderNumber);

        expectStatus(post(5, "[]", reference, phone), 409);
        assertEquals(orderNumber, claimedOrder());
        assertEquals(2, orderCount(table.getId()), "Only the full-price and credited orders should exist");

        HttpResponse<String> ordinary = post(5, "[]", null, null);
        expectCreated(ordinary);
        String otherOrder = new tools.jackson.databind.ObjectMapper()
            .readTree(ordinary.body()).get("orderNumber").asString();
        assertFalse(otherOrder.isBlank(), "Ordinary checkout must return an order number");
        assertNotEquals(orderNumber, otherOrder, "Each checkout must return its own order number");
        assertReceipt(ordinary.body(), "1600", "0", "1600");
        assertMoney("1600.00", otherOrder, "total_amount");

        // Orders created before reservation credits have a null credit column.
        db.update("update restaurant_orders set reservation_credit=null where order_number=?", otherOrder);
        assertReceipt(readOrder(otherOrder), "1600", "0", "1600");
        assertEquals(3, orderCount(table.getId()));
    }

    private HttpResponse<String> post(int quantity, String addons, String ref,
                                      String bookingPhone) throws Exception {
        String creditFields = ref == null ? "" :
            "\"reservationReference\":\"" + ref + "\",\"reservationPhone\":\"" + bookingPhone + "\",";
        String body = """
            {"tableToken":"%s",%s"paymentMethod":"CASH","items":[
              {"foodId":1,"quantity":%d,"spiceLevel":"Medium","selectedAddons":%s}
            ]}
            """.formatted(token, creditFields, quantity, addons);
        HttpRequest req = HttpRequest.newBuilder(
                URI.create("http://127.0.0.1:" + port + "/api/orders"))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        return client.send(req, HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void managerCanStopAndResumeSalesWithoutCreatingAnOrderForASoldOutDish() throws Exception {
        var table = tables.saveAndFlush(new RestaurantTable(98, token));
        try {
            assertEquals(401, availability(false, "wrong-key").statusCode());
            assertEquals(200, availability(false, "availability-test-key").statusCode());
            assertEquals(200, availability(false, "availability-test-key").statusCode());

            var menuRequest = HttpRequest.newBuilder(
                URI.create("http://127.0.0.1:" + port + "/api/menu")).GET().build();
            String menu = client.send(menuRequest, HttpResponse.BodyHandlers.ofString()).body();
            assertTrue(menu.contains("\"available\":false"), menu);

            var blocked = post(1, "[]", null, null);
            expectStatus(blocked, 409);
            assertTrue(blocked.body().contains("Chicken Biryani"), blocked::body);
            assertTrue(blocked.body().contains("SOLD_OUT"), blocked::body);
            assertEquals(0, orderCount(table.getId()));

            assertEquals(200, availability(true, "availability-test-key").statusCode());
            expectCreated(post(1, "[]", null, null));
            assertEquals(1, orderCount(table.getId()));
        } finally {
            db.update("delete from sold_out_dishes where food_id=1");
        }
    }

    private HttpResponse<String> availability(boolean available, String key) throws Exception {
        var request = HttpRequest.newBuilder(URI.create(
            "http://127.0.0.1:" + port + "/api/admin/menu/1/availability"))
            .header("Content-Type", "application/json")
            .header("X-Admin-Key", key)
            .PUT(HttpRequest.BodyPublishers.ofString("{\"available\":" + available + "}"))
            .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private String readOrder(String number) throws Exception {
        var req = HttpRequest.newBuilder(
            URI.create("http://127.0.0.1:" + port + "/api/orders/" + number)).GET().build();
        var response = client.send(req, HttpResponse.BodyHandlers.ofString());
        expectStatus(response, 200);
        return response.body();
    }

    private void assertReceipt(String body, String subtotal, String credit, String total) throws Exception {
        var json = new tools.jackson.databind.ObjectMapper().readTree(body);
        var expected = java.util.Map.of(
            "foodSubtotal", subtotal, "reservationCredit", credit, "totalAmount", total);
        for (var entry : expected.entrySet()) {
            var field = json.get(entry.getKey());
            assertNotNull(field, () -> "Missing " + entry.getKey() + " in " + body);
            assertTrue(field.isNumber(), () -> "Expected numeric " + entry.getKey());
            assertEquals(0, new BigDecimal(entry.getValue()).compareTo(field.decimalValue()),
                () -> "Incorrect " + entry.getKey() + " in " + body);
        }
    }

    @Test
    void customerReceiptReflectsConfirmationReschedulingAndCancellation() throws Exception {
        var table = tables.saveAndFlush(new RestaurantTable(97, token));
        var start = LocalDateTime.now().plusDays(1).withSecond(0).withNano(0);
        db.update("""
            insert into reservations
                (table_id, customer_name, customer_phone, party_size, reservation_start,
                 reservation_end, duration_minutes, status, created_at, updated_at,
                 deposit_reference, deposit_amount, deposit_state)
            values (?, ?, ?, 3, ?, ?, 60, 'PENDING', current_timestamp, current_timestamp,
                    ?, 200, 'PAID')
            """, table.getId(), "Private customer", phone, start, start.plusHours(1), reference);

        var pending = reservationReceipt();
        assertEquals("PAID", pending.get("state").asString());
        assertEquals("PENDING", pending.get("bookingStatus").asString());
        assertEquals(97, pending.get("tableNumber").asInt());
        assertEquals(3, pending.get("partySize").asInt());
        assertFalse(pending.has("customerPhone"));
        assertFalse(pending.has("customerName"));
        assertFalse(pending.has("customerEmail"));

        var later = start.plusHours(2);
        db.update("""
            update reservations set status='CONFIRMED', reservation_start=?, reservation_end=?
             where deposit_reference=?
            """, later, later.plusHours(1), reference);
        var confirmed = reservationReceipt();
        assertEquals("CONFIRMED", confirmed.get("bookingStatus").asString());
        assertEquals(later, LocalDateTime.parse(confirmed.get("reservationStart").asString()));
        assertEquals(later.plusHours(1), LocalDateTime.parse(confirmed.get("reservationEnd").asString()));

        db.update("update reservations set status='CANCELLED' where deposit_reference=?", reference);
        var cancelled = reservationReceipt();
        assertEquals("CANCELLED", cancelled.get("bookingStatus").asString());
        assertEquals("PAID", cancelled.get("state").asString());
    }

    private tools.jackson.databind.JsonNode reservationReceipt() throws Exception {
        var request = HttpRequest.newBuilder(URI.create(
            "http://127.0.0.1:" + port + "/api/reservation-deposits/" + reference)).GET().build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        expectStatus(response, 200);
        return new tools.jackson.databind.ObjectMapper().readTree(response.body());
    }

    private void assertManagerCreditOrder(String expectedOrder) throws Exception {
        var request = HttpRequest.newBuilder(URI.create(
            "http://127.0.0.1:" + port + "/api/admin/reservations"))
            .header("X-Admin-Key", "availability-test-key")
            .GET().build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        expectStatus(response, 200);
        var rows = new tools.jackson.databind.ObjectMapper().readTree(response.body());

        for (var row : rows) {
            var ref = row.get("depositReference");
            if (ref == null || !reference.equals(ref.asString())) continue;
            var linked = row.get("depositCreditOrderNumber");
            if (expectedOrder == null) {
                assertTrue(linked == null || linked.isNull(),
                    "An unused deposit should have no linked food order");
            } else {
                assertNotNull(linked, "Manager response is missing the credited order");
                assertEquals(expectedOrder, linked.asString());
            }
            return;
        }
        fail("The manager reservation list did not contain the test booking.");
    }

    @Test
    void checkInPersistsOneTimestampAndBlocksNoShow() throws Exception {
        var table = tables.saveAndFlush(new RestaurantTable(96, token));
        var today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Dhaka"));
        var start = today.atTime(18, 0);
        db.update("""
            insert into reservations
                (table_id, customer_name, customer_phone, party_size, reservation_start,
                 reservation_end, duration_minutes, status, created_at, updated_at,
                 deposit_reference, deposit_amount, deposit_state)
            values (?, 'Check-in test', ?, 2, ?, ?, 60, 'PENDING',
                    current_timestamp, current_timestamp, ?, 200, 'PAID')
            """, table.getId(), phone, start, start.plusHours(1), reference);
        Long id = db.queryForObject("select id from reservations where deposit_reference=?",
            Long.class, reference);

        String base = "http://127.0.0.1:" + port + "/api/admin/reservations/" + id;
        var endpoint = URI.create(base + "/check-in");
        var unauthorized = HttpRequest.newBuilder(endpoint)
            .PUT(HttpRequest.BodyPublishers.noBody()).build();
        expectStatus(client.send(unauthorized, HttpResponse.BodyHandlers.ofString()), 401);

        var checkIn = HttpRequest.newBuilder(endpoint).header("X-Admin-Key", "availability-test-key")
            .PUT(HttpRequest.BodyPublishers.noBody()).build();
        expectStatus(client.send(checkIn, HttpResponse.BodyHandlers.ofString()), 409);

        var tomorrow = start.plusDays(1);
        db.update("update reservations set status='CONFIRMED', reservation_start=?, reservation_end=? where id=?",
            tomorrow, tomorrow.plusHours(1), id);
        expectStatus(client.send(checkIn, HttpResponse.BodyHandlers.ofString()), 409);
        db.update("update reservations set reservation_start=?, reservation_end=? where id=?",
            start, start.plusHours(1), id);

        var mapper = new tools.jackson.databind.ObjectMapper();
        // Two independent HTTP requests race for the first check-in.
        var first = client.sendAsync(checkIn, HttpResponse.BodyHandlers.ofString());
        var second = client.sendAsync(checkIn, HttpResponse.BodyHandlers.ofString());
        var a = first.join();
        var b = second.join();
        expectStatus(a, 200);
        expectStatus(b, 200);

        var row = mapper.readTree(a.body());
        var arrival = java.time.Instant.parse(row.get("checkedInAt").asString());
        assertEquals("CONFIRMED", row.get("status").asString());
        assertEquals(arrival, java.time.Instant.parse(mapper.readTree(b.body()).get("checkedInAt").asString()));
        assertEquals(arrival, java.time.Instant.parse(reservationReceipt().get("checkedInAt").asString()));

        var statusEndpoint = URI.create(base + "/status");
        for (String next : java.util.List.of("NO_SHOW", "COMPLETED")) {
            var change = HttpRequest.newBuilder(statusEndpoint)
                .header("X-Admin-Key", "availability-test-key")
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString("{\"status\":\"" + next + "\"}"))
                .build();
            expectStatus(client.send(change, HttpResponse.BodyHandlers.ofString()),
                next.equals("NO_SHOW") ? 409 : 200);
        }
        assertEquals("COMPLETED", reservationReceipt().get("bookingStatus").asString());
    }

    @Test
    void guestPhoneCheckInAppearsInManagerQueueAndRetriesKeepArrivalTime() throws Exception {
        var table = tables.saveAndFlush(new RestaurantTable(95, token));
        var start = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Dhaka")).atTime(13, 0);
        db.update("""
            insert into reservations
                (table_id, customer_name, customer_phone, party_size, reservation_start,
                 reservation_end, duration_minutes, status, created_at, updated_at,
                 deposit_reference, deposit_amount, deposit_state)
            values (?, 'Phone check-in test', ?, 2, ?, ?, 60, 'PENDING',
                    current_timestamp, current_timestamp, ?, 200, 'PAID')
            """, table.getId(), phone, start, start.plusHours(1), reference);

        String base = "http://127.0.0.1:" + port;
        var uri = URI.create(base + "/api/reservations/receipt/" + reference + "/check-in");
        String phoneOrigin = "http://192.168.0.109:5173";

        var preflight = HttpRequest.newBuilder(uri)
            .header("Origin", phoneOrigin)
            .header("Access-Control-Request-Method", "PUT")
            .method("OPTIONS", HttpRequest.BodyPublishers.noBody()).build();
        var cors = client.send(preflight, HttpResponse.BodyHandlers.ofString());
        assertTrue(cors.statusCode() >= 200 && cors.statusCode() < 300, cors::body);
        assertEquals(phoneOrigin, cors.headers().firstValue("Access-Control-Allow-Origin").orElse(""));
        assertTrue(cors.headers().firstValue("Access-Control-Allow-Methods").orElse("").contains("PUT"));

        var guest = HttpRequest.newBuilder(uri).header("Origin", phoneOrigin)
            .PUT(HttpRequest.BodyPublishers.noBody()).build();
        expectStatus(client.send(guest, HttpResponse.BodyHandlers.ofString()), 409);
        db.update("update reservations set status='CONFIRMED' where deposit_reference=?", reference);

        var accepted = client.send(guest, HttpResponse.BodyHandlers.ofString());
        expectStatus(accepted, 204);
        assertEquals(phoneOrigin, accepted.headers().firstValue("Access-Control-Allow-Origin").orElse(""));
        var first = reservationReceipt();
        var arrival = java.time.Instant.parse(first.get("checkedInAt").asString());

        expectStatus(client.send(guest, HttpResponse.BodyHandlers.ofString()), 204);
        assertEquals(arrival, java.time.Instant.parse(reservationReceipt().get("checkedInAt").asString()));

        var manager = HttpRequest.newBuilder(URI.create(base + "/api/admin/reservations"))
            .header("X-Admin-Key", "availability-test-key").GET().build();
        var response = client.send(manager, HttpResponse.BodyHandlers.ofString());
        expectStatus(response, 200);
        var rows = new tools.jackson.databind.ObjectMapper().readTree(response.body());
        for (var row : rows) {
            if (row.get("id").asLong() == first.get("reservationId").asLong()) {
                assertEquals("CONFIRMED", row.get("status").asString());
                assertEquals(arrival, java.time.Instant.parse(row.get("checkedInAt").asString()));
                return;
            }
        }
        fail("The checked-in reservation was absent from the manager queue.");
    }

    private String claimedOrder() {
        return db.queryForObject("""
            select deposit_credit_order_number from reservations where deposit_reference=?
            """, String.class, reference);
    }

    private int orderCount(Long tableId) {
        return db.queryForObject("select count(*) from restaurant_orders where table_id=?",
            Integer.class, tableId);
    }

    private void assertMoney(String expected, String number, String column) {
        BigDecimal actual = db.queryForObject(
            "select " + column + " from restaurant_orders where order_number=?",
            BigDecimal.class, number);
        assertNotNull(actual);
        assertEquals(0, new BigDecimal(expected).compareTo(actual),
            column + " expected " + expected + ", got " + actual);
    }

    private void expectStatus(HttpResponse<String> response, int expected) {
        assertEquals(expected, response.statusCode(), response::body);
    }

    private void expectCreated(HttpResponse<String> response) {
        assertTrue(response.statusCode() == 200 || response.statusCode() == 201,
            () -> "Order creation returned HTTP " + response.statusCode() + ": " + response.body());
    }
}