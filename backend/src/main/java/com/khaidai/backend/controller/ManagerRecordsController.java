package com.khaidai.backend.controller;

import com.khaidai.backend.service.AdminAnalyticsService;
import com.khaidai.backend.service.KitchenStationService;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/records")
@CrossOrigin(
    originPatterns = {
        "http://localhost:*",
        "http://127.0.0.1:*",
        "http://192.168.*:*",
        "http://10.*:*",
        "http://172.*:*",
    }
)
public class ManagerRecordsController {

    private final JdbcTemplate db;
    private final KitchenStationService auth;
    private final AdminAnalyticsService analytics;

    public ManagerRecordsController(
        JdbcTemplate db,
        KitchenStationService auth,
        AdminAnalyticsService analytics
    ) {
        this.db = db;
        this.auth = auth;
        this.analytics = analytics;
    }

    public record Close(LocalDate date, BigDecimal counted, String manager, String explanation) {}

    public record Rule(String reward, int visits) {}

    public record Redeem(String phone, long ruleId, long firstVisit) {}

    public record Account(
        List<Map<String, Object>> rule,
        List<Long> unused,
        List<Map<String, Object>> history
    ) {}

    @GetMapping("/closes")
    public List<Map<String, Object>> closes(@RequestHeader("X-Admin-Key") String key) {
        auth.validate(key);
        return db.queryForList(
            "select *, counted-recorded as variance from cash_closes order by close_date desc"
        );
    }

    @PostMapping("/closes")
    @Transactional
    public void close(@RequestHeader("X-Admin-Key") String key, @RequestBody Close c) {
        auth.validate(key);
        if (
            c.date() == null ||
            c.date().isAfter(LocalDate.now(ZoneId.of("Asia/Dhaka"))) ||
            c.counted() == null ||
            c.counted().signum() < 0 ||
            c.counted().scale() > 2 ||
            c.counted().compareTo(new BigDecimal("100000000000000")) >= 0 ||
            c.manager() == null ||
            c.manager().isBlank() ||
            c.manager().length() > 100
        ) throw invalid("Check date, counted cash and manager name.");
        var recorded = analytics.getAnalytics(key, c.date(), c.date()).cashRevenue();
        String note = Objects.toString(c.explanation(), "").trim();
        if (note.length() > 500 || (c.counted().compareTo(recorded) != 0 && note.isEmpty())) throw invalid(
            "Explain the cash variance (up to 500 characters)."
        );
        try {
            db.update(
                "insert into cash_closes(close_date,recorded,counted,manager_name,explanation,closed_at) values(?,?,?,?,?,current_timestamp)",
                c.date(),
                recorded,
                c.counted(),
                c.manager().trim(),
                note
            );
        } catch (DuplicateKeyException e) {
            throw conflict("That day already has a saved close.");
        }
    }

    private List<Map<String, Object>> latestRule() {
        return db.queryForList(
            "select id,reward_name,visits from visit_reward_rules order by id desc limit 1"
        );
    }

    @GetMapping("/reward-rule")
    public List<Map<String, Object>> rule(@RequestHeader("X-Admin-Key") String key) {
        auth.validate(key);
        return latestRule();
    }

    @PostMapping("/reward-rule")
    public void configure(@RequestHeader("X-Admin-Key") String key, @RequestBody Rule r) {
        auth.validate(key);
        if (
            r.reward() == null ||
            r.reward().isBlank() ||
            r.reward().length() > 100 ||
            r.visits() < 1 ||
            r.visits() > 10000
        ) throw invalid("Enter a reward and a threshold of 1 to 10,000 visits.");
        db.update(
            "insert into visit_reward_rules(reward_name,visits) values(?,?)",
            r.reward().trim(),
            r.visits()
        );
    }

    private static String phone(String raw) {
        var m = java.util.regex.Pattern.compile("^(?:(?:\\+|00)?880|0)(1[3-9]\\d{8})$").matcher(
            Objects.toString(raw, "").replaceAll("[\\s()-]", "")
        );
        return m.matches() ? "0" + m.group(1) : "";
    }

    private List<Long> unused(String phone) {
        return db
            .query(
                """
                select r.id,r.customer_phone from reservations r
                where (r.status='COMPLETED' or (r.status='CONFIRMED' and r.checked_in_at is not null))
                and not exists (select 1 from reward_visits v where v.reservation_id=r.id)
                order by r.id
                """,
                (rs, n) -> phone.equals(phone(rs.getString(2))) ? rs.getLong(1) : null
            )
            .stream()
            .filter(Objects::nonNull)
            .toList();
    }

    public record Eligible(
        String name,
        String phone,
        int visits,
        int rewards
    ) {}

    @GetMapping("/eligible")
    public List<Eligible> eligible(
        @RequestHeader("X-Admin-Key") String key
    ) {
        auth.validate(key);

        var rules = latestRule();

        if (rules.isEmpty()) {
            return List.of();
        }

        int threshold =
            ((Number) rules.get(0).get("visits")).intValue();

        Map<String, Integer> counts = new HashMap<>();
        Map<String, String> names = new HashMap<>();

        db.query("""
            select r.customer_phone, r.customer_name
            from reservations r
            where (
                r.status='COMPLETED'
                or (
                    r.status='CONFIRMED'
                    and r.checked_in_at is not null
                )
            )
            and not exists (
                select 1
                from reward_visits v
                where v.reservation_id=r.id
            )
            order by r.reservation_start desc, r.id desc
            """, rs -> {

                String p = phone(rs.getString(1));

                if (!p.isEmpty()) {
                    names.putIfAbsent(p, rs.getString(2));
                    counts.merge(p, 1, Integer::sum);
                }
            });

        return counts.entrySet().stream()
            .filter(e -> e.getValue() >= threshold)
            .map(e -> new Eligible(
                names.get(e.getKey()),
                e.getKey(),
                e.getValue(),
                e.getValue() / threshold
            ))
            .sorted(
                Comparator.comparingInt(Eligible::visits)
                    .reversed()
                    .thenComparing(Eligible::phone)
            )
            .toList();
    }

    public record Lookup(String phone) {}

    @PostMapping("/guest")
    public Account lookup(@RequestHeader("X-Admin-Key") String key, @RequestBody Lookup body) {
        auth.validate(key);
        String p = phone(body.phone());
        if (p.isEmpty()) throw invalid("Enter a valid booking phone.");
        return new Account(
            latestRule(),
            unused(p),
            db.queryForList(
                "select reward_name,visits,redeemed_at from visit_redemptions where phone=? order by redeemed_at desc",
                p
            )
        );
    }

    @PostMapping("/redeem")
    @Transactional
    public void redeem(@RequestHeader("X-Admin-Key") String key, @RequestBody Redeem body) {
        auth.validate(key);
        String p = phone(body.phone());
        if (p.isEmpty()) throw invalid("Invalid booking phone.");
        var rules = db.queryForList(
            "select id,reward_name,visits from visit_reward_rules order by id desc limit 1 for update"
        );
        if (rules.isEmpty() || ((Number) rules.get(0).get("id")).longValue() != body.ruleId()) throw conflict(
            "Reward changed. Refresh the guest."
        );
        var rule = rules.get(0);
        int amount = ((Number) rule.get("visits")).intValue();
        var visits = unused(p);
        if (visits.size() < amount || visits.get(0) != body.firstVisit()) throw conflict(
            "Visit balance changed. Refresh the guest."
        );
        UUID id = UUID.randomUUID();
        db.update(
            "insert into visit_redemptions(id,phone,reward_name,visits,redeemed_at) values(?,?,?,?,current_timestamp)",
            id,
            p,
            rule.get("reward_name"),
            amount
        );
        for (long visit : visits.subList(0, amount))
            db.update("insert into reward_visits(reservation_id,redemption_id) values(?,?)", visit, id);
    }

    private static ResponseStatusException invalid(String m) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, m);
    }

    private static ResponseStatusException conflict(String m) {
        return new ResponseStatusException(HttpStatus.CONFLICT, m);
    }
}
