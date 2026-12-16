package com.khaidai.backend.controller;

import com.khaidai.backend.service.MenuCatalog;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/menu")
@CrossOrigin(originPatterns = {
    "http://localhost:*", "http://127.0.0.1:*", "http://192.168.*:*",
    "http://10.*:*", "http://172.*:*"
})
public class MenuController {
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    public MenuController(org.springframework.jdbc.core.JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }
    private static final List<String> SPICE_ORDER =
        List.of("Not Spicy", "Mild", "Medium", "Hot");

    public record MenuItem(
        int id, String name, String category, String description,
        BigDecimal price, int time, String defaultSpice, List<String> spiceOptions,
        List<String> ingredients, List<String> allergens,
        List<MenuCatalog.Addon> addons, String image, boolean available
    ) {}

    private record Display(
        String category, String description, String defaultSpice,
        List<String> ingredients, List<String> allergens, String image
    ) {}

    @GetMapping
    public List<MenuItem> menu() {
        var rows = new java.util.TreeMap<Integer,MenuItem>();

        defaults().forEach(
            m -> rows.put(m.id(),m)
        );

        MenuStudio.edits(jdbc).forEach(
            e -> rows.put(e.item().id(),e.item())
        );

        var soldOut = new java.util.HashSet<>(
            jdbc.queryForList("select food_id from sold_out_dishes", Integer.class));
        return rows.values()
            .stream()
            .map(m -> MenuStudio.copy(
                m,
                m.id(),
                !soldOut.contains(m.id())
            ))
            .toList();
    }

    List<MenuItem> defaults(){

        return MenuCatalog.all().stream().map(food -> {
            Display d = display(food.id());
            List<String> spices = food.spiceOptions().stream()
                .sorted(Comparator.comparingInt((String value) -> {
                    int i = SPICE_ORDER.indexOf(value);
                    return i < 0 ? Integer.MAX_VALUE : i;
                }).thenComparing(Comparator.naturalOrder()))
                .toList();
            List<MenuCatalog.Addon> addons = food.addons().values().stream()
                .sorted(Comparator.comparing(MenuCatalog.Addon::name))
                .toList();

            return new MenuItem(food.id(), food.name(), d.category(), d.description(),
                food.price(), food.preparationTimeMinutes(), d.defaultSpice(), spices,
                d.ingredients(), d.allergens(), addons, d.image(), true);
        }).toList();
    }

    private Display display(int id) {
        return switch (id) {
            case 1 -> new Display("Main Course",
                "Fragrant basmati rice with tender chicken and aromatic spices.", "Medium",
                List.of("Basmati rice", "Chicken", "Yogurt", "Onion", "Ginger and garlic", "Biryani spices", "Fresh coriander"),
                List.of("Milk (yogurt)"),
                "https://images.unsplash.com/photo-1559528896-c5310744cce8?w=700&auto=format&fit=crop");
            case 2 -> new Display("Fast Food",
                "Juicy beef patty with fresh lettuce, cheese and special sauce.", "Mild",
                List.of("Beef patty", "Burger bun", "Lettuce", "Tomato", "Onion", "Special sauce", "Cheese"),
                List.of("Wheat (bun)", "Milk (cheese)", "Check sauce ingredients"),
                "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=700");
            case 3 -> new Display("Main Course",
                "Creamy pasta with grilled chicken and herbs.", "Mild",
                List.of("Pasta", "Chicken", "Cream", "Parmesan cheese", "Garlic", "Mixed herbs"),
                List.of("Wheat", "Milk"),
                "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=700");
            case 4 -> new Display("Main Course",
                "Tender grilled chicken served with fresh vegetables.", "Medium",
                List.of("Chicken", "Olive oil", "Garlic", "Lemon", "Mixed herbs", "Seasonal vegetables"),
                List.of("Verify marinade and seasoning"),
                "https://images.unsplash.com/photo-1532550907401-a500c9a57435?w=700");
            case 5 -> new Display("Snacks",
                "Golden crispy potato fries with a delicious dip.", "Not Spicy",
                List.of("Potatoes", "Vegetable oil", "Salt"),
                List.of("Check shared fryer and seasoning"),
                "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=700");
            case 6 -> new Display("Drinks",
                "Refreshing fresh lemon juice with a hint of mint.", "Not Spicy",
                List.of("Fresh lemon", "Water", "Sugar", "Mint leaves", "Ice"),
                List.of("Not yet verified"),
                "https://images.unsplash.com/photo-1656936637945-571e3f0893f9?w=700&auto=format&fit=crop");
            default -> throw new IllegalStateException("Missing customer menu details for food " + id);
        };
    }
}
