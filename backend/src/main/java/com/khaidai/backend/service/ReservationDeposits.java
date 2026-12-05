package com.khaidai.backend.service;

import com.khaidai.backend.dto.ReservationRequests;
import com.khaidai.backend.dto.ReservationResponse;
import java.math.BigDecimal;
import java.net.URI;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

@Configuration
@EnableScheduling
class ReservationDepositScheduling {}

@Service
public class ReservationDeposits {
    public record Checkout(long reservationId, String reference, String gatewayUrl) {}
    public record Receipt(long reservationId, String state, String bookingStatus,
                          int tableNumber, int partySize,
                          java.time.LocalDateTime reservationStart,
                          java.time.LocalDateTime reservationEnd, java.time.Instant checkedInAt) {}

    private final ReservationService bookings;
    private final JdbcTemplate db;
    private final RestClient http = RestClient.create();

    @Value("${sslcommerz.store-id:}") private String store;
    @Value("${sslcommerz.store-password:}") private String password;
    @Value("${sslcommerz.base-url}") private String gateway;
    @Value("${sslcommerz.callback-base-url}") private String callbackBase;

    public ReservationDeposits(ReservationService bookings, JdbcTemplate db) {
        this.bookings = bookings;
        this.db = db;
    }

    // Separate database operation. A hold is committed before contacting the gateway.
    public Checkout start(ReservationRequests.CreateReservationRequest request) {
        if (store.isBlank() || password.isBlank()) {
            throw problem(HttpStatus.SERVICE_UNAVAILABLE, "Reservation payments are unavailable.");
        }
        if (request.customerEmail() == null || request.customerEmail().isBlank()) {
            throw problem(HttpStatus.BAD_REQUEST, "Enter an email for payment checkout.");
        }

        expire();
        String ref = "KR" + UUID.randomUUID().toString().replace("-", "").substring(0, 28);
        ReservationResponse booking = bookings.create(request, ref);
        var form = new LinkedMultiValueMap<String,String>();
        form.add("store_id", store);
        form.add("store_passwd", password);
        form.add("total_amount", "200.00");
        form.add("currency", "BDT");
        form.add("tran_id", ref);
        form.add("value_a", String.valueOf(booking.id()));
        form.add("cus_name", request.customerName());
        form.add("cus_email", request.customerEmail());
        form.add("cus_phone", request.customerPhone());
        form.add("cus_add1", "Restaurant table reservation");
        form.add("cus_city", "N/A");
        form.add("cus_country", "Bangladesh");
        form.add("shipping_method", "NO");
        form.add("product_name", "Table reservation deposit");
        form.add("product_category", "Reservation");
        form.add("product_profile", "general");
        for (String kind : Set.of("success","fail","cancel","ipn")) {
            form.add(kind + "_url", callbackBase.replaceAll("/+$","")
                    + "/api/reservation-deposits/callback/" + kind);
        }

        try {
            Map<?,?> result = http.post().uri(base() + "/gwprocess/v4/api.php")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form).retrieve().body(Map.class);
            if (result == null || !"SUCCESS".equals(result.get("status"))) {
                throw new IllegalArgumentException("Session rejected");
            }
            URI page = URI.create(String.valueOf(result.get("GatewayPageURL")));
            if (!"https".equalsIgnoreCase(page.getScheme()) || page.getUserInfo() != null
                    || !URI.create(base()).getHost().equalsIgnoreCase(page.getHost())) {
                throw new IllegalArgumentException("Unexpected gateway URL");
            }
            return new Checkout(booking.id(), ref, page.toString());
        } catch (RestClientException | IllegalArgumentException ex) {
            db.update("""
                update reservations set deposit_state='INIT_FAILED', status='CANCELLED'
                where deposit_reference=? and deposit_state='AWAITING'
                """, ref);
            throw problem(HttpStatus.BAD_GATEWAY, "Could not open payment checkout. Check availability and retry.");
        }
    }

    @Scheduled(fixedDelay = 30000)
    public void expire() {
        db.update("""
            update reservations set deposit_state='EXPIRED', status='CANCELLED'
            where deposit_state='AWAITING' and deposit_expires_at <= current_timestamp
            """);
    }

    public Receipt receipt(String ref) {
        if (ref == null || !ref.matches("KR[0-9a-f]{28}")) {
            throw problem(HttpStatus.BAD_REQUEST, "Invalid deposit reference.");
        }
        return db.query("""
                select r.id, r.deposit_state, r.status, t.table_number, r.party_size,
                       r.reservation_start, r.reservation_end, r.checked_in_at
                  from reservations r
                  join restaurant_tables t on t.id = r.table_id
                 where r.deposit_reference=?
                """, (rs, row) -> new Receipt(
                    rs.getLong("id"), rs.getString("deposit_state"), rs.getString("status"),
                    rs.getInt("table_number"), rs.getInt("party_size"),
                    rs.getObject("reservation_start", java.time.LocalDateTime.class),
                    rs.getObject("reservation_end", java.time.LocalDateTime.class),
                    rs.getTimestamp("checked_in_at") == null ? null :
                        rs.getTimestamp("checked_in_at").toInstant()), ref)
                .stream().findFirst().orElseThrow(() ->
                    problem(HttpStatus.NOT_FOUND, "Deposit not found."));
    }

    public void verify(String ref, String validationId) {
        Receipt receipt = receipt(ref);
        if (validationId == null || validationId.isBlank() || validationId.length() > 200) {
            throw problem(HttpStatus.BAD_REQUEST, "Missing or invalid validation ID.");
        }
        URI uri = UriComponentsBuilder.fromUriString(base() + "/validator/api/validationserverAPI.php")
                .queryParam("val_id", "{v}").queryParam("store_id", "{s}")
                .queryParam("store_passwd", "{p}").queryParam("format","json")
                .encode().buildAndExpand(validationId, store, password).toUri();
        Map<?,?> data;
        try {
            data = http.get().uri(uri).retrieve().body(Map.class);
        } catch (RestClientException ex) {
            throw problem(HttpStatus.BAD_GATEWAY, "Payment verification temporarily unavailable.");
        }
        if (data == null || !"DONE".equals(data.get("APIConnect"))) {
            throw problem(HttpStatus.BAD_GATEWAY, "Payment verification unavailable.");
        }

        BigDecimal amount;
        try {
            amount = new BigDecimal(String.valueOf(data.get("amount")));
        } catch (NumberFormatException ex) {
            throw problem(HttpStatus.BAD_REQUEST, "Invalid gateway amount.");
        }
        if (!Set.of("VALID","VALIDATED").contains(String.valueOf(data.get("status")))
                || !ref.equals(data.get("tran_id"))
                || !validationId.equals(data.get("val_id"))
                || !String.valueOf(receipt.reservationId()).equals(String.valueOf(data.get("value_a")))
                || !"BDT".equals(data.get("currency"))
                || amount.compareTo(new BigDecimal("200.00")) != 0) {
            throw problem(HttpStatus.BAD_REQUEST, "Deposit verification mismatch.");
        }

        // A conditional update serializes IPN, browser callbacks and hold expiry.
        // A settled receipt cannot be credited twice or restored to an unpaid state.
        boolean lowRisk = "0".equals(String.valueOf(data.get("risk_level")));
        int paid = lowRisk ? db.update("""
            update reservations set deposit_state='PAID', deposit_validation_id=?
            where deposit_reference=? and deposit_state='AWAITING'
              and status='PENDING' and deposit_expires_at > current_timestamp
            """, validationId, ref) : 0;
        if (paid == 0) {
            db.update("""
                update reservations set deposit_state='REVIEW', deposit_validation_id=?, status='CANCELLED'
                where deposit_reference=? and deposit_state in ('AWAITING','EXPIRED','INIT_FAILED')
                """, validationId, ref);
        }
    }

    private String base() { return gateway.replaceAll("/+$",""); }

    private static ResponseStatusException problem(HttpStatus code, String message) {
        return new ResponseStatusException(code, message);
    }
}