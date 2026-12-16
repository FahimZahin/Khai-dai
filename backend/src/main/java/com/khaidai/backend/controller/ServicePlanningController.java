package com.khaidai.backend.controller;

import com.khaidai.backend.service.KitchenStationService;
import com.khaidai.backend.service.MenuCatalog;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/service-planning")
@CrossOrigin(
    originPatterns = {
        "http://localhost:*",
        "http://127.0.0.1:*",
        "http://192.168.*:*",
        "http://10.*:*",
        "http://172.*:*",
    }
)
public class ServicePlanningController {

    private final JdbcTemplate db;
    private final KitchenStationService auth;

    public ServicePlanningController(JdbcTemplate db, KitchenStationService auth) {
        this.db = db;
        this.auth = auth;
    }

    public record Dish(int id, String name, BigDecimal price) {}

    public record Portion(long food, long ingredient, BigDecimal quantity) {}

    public record Stock(
        long id,
        String name,
        String unit,
        boolean active,
        BigDecimal onHand,
        BigDecimal reorder,
        BigDecimal incoming,
        BigDecimal cost,
        BigDecimal committed
    ) {}

    public record Units(LocalDate date, long food, long quantity) {}

    public record Plan(
        LocalDate today,
        List<Dish> dishes,
        List<Stock> stock,
        List<Portion> portions,
        List<Units> sales
    ) {}

    @GetMapping
    public Plan plan(@RequestHeader("X-Admin-Key") String key) {
        auth.validate(key);
        var zone = ZoneId.of("Asia/Dhaka");
        var today = LocalDate.now(zone);
        var stock = db.query(
            """
            select g.id,g.name,g.unit,g.active,g.current_stock,g.reorder_level,
                   coalesce(p.incoming,0),p.cost,coalesce(w.required,0)
            from inventory_ingredients g
            left join (select i.ingredient_id,
                sum(case when o.status in ('ORDERED','PARTIALLY_RECEIVED') then i.quantity_ordered-i.quantity_received else 0 end) incoming,
                sum(i.quantity_received*i.unit_cost)/nullif(sum(i.quantity_received),0) cost
                from purchase_order_items i join purchase_orders o on o.id=i.purchase_order_id group by i.ingredient_id) p
                on p.ingredient_id=g.id
            left join (select r.ingredient_id,sum(i.quantity*r.quantity_per_serving) required
                from order_items i join restaurant_orders o on i.order_id=o.id join menu_recipe_ingredients r on r.food_id=i.food_id
                where o.status in ('PENDING','ACCEPTED','PREPARING') and not o.inventory_deducted group by r.ingredient_id) w
                on w.ingredient_id=g.id order by g.name,g.id
            """,
            (r, n) ->
                new Stock(
                    r.getLong(1),
                    r.getString(2),
                    r.getString(3),
                    r.getBoolean(4),
                    r.getBigDecimal(5),
                    r.getBigDecimal(6),
                    r.getBigDecimal(7),
                    r.getBigDecimal(8),
                    r.getBigDecimal(9)
                )
        );
        var portions = db.query(
            "select food_id,ingredient_id,quantity_per_serving from menu_recipe_ingredients",
            (r, n) -> new Portion(r.getLong(1), r.getLong(2), r.getBigDecimal(3))
        );
        var sales = db.query(
            """
            select p.day_paid,i.food_id,i.quantity from order_items i join
            (select order_id,min(paid_at) day_paid from payments where status='PAID' and currency='BDT' group by order_id) p
            on p.order_id=i.order_id where p.day_paid>=? and p.day_paid<?
            """,
            (r, n) ->
                new Units(
                    r.getTimestamp(1).toInstant().atZone(zone).toLocalDate(),
                    r.getLong(2),
                    r.getLong(3)
                ),
            today.minusDays(35).atStartOfDay(zone).toOffsetDateTime(),
            today.atStartOfDay(zone).toOffsetDateTime()
        );
        return new Plan(
            today,
            com.khaidai.backend.controller.MenuStudio.foods(db)
                .stream()
                .map(f -> new Dish(f.id(), f.name(), f.price()))
                .toList(),
            stock,
            portions,
            sales
        );
    }
}
