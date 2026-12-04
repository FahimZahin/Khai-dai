package com.khaidai.backend;

import com.khaidai.backend.controller.MenuController;
import com.khaidai.backend.service.MenuCatalog;
import java.util.HashSet;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class MenuCatalogResponseTests {
    @Test
    void customerMenuUsesTheCheckoutCatalogForEveryDishAndAddon() {
        var jdbc = org.mockito.Mockito.mock(org.springframework.jdbc.core.JdbcTemplate.class);
        var menu = new MenuController(jdbc).menu();
        var catalog = MenuCatalog.all();
        assertFalse(menu.isEmpty());
        assertEquals(catalog.stream().map(MenuCatalog.FoodItem::id).toList(),
            menu.stream().map(MenuController.MenuItem::id).toList());

        for (var item : menu) {
            var food = MenuCatalog.findById(item.id());
            assertEquals(food.name(), item.name());
            assertEquals(food.price(), item.price());
            assertEquals(food.preparationTimeMinutes().intValue(), item.time());
            assertEquals(food.spiceOptions(), new HashSet<>(item.spiceOptions()));
            assertTrue(item.spiceOptions().contains(item.defaultSpice()));
            assertEquals(new HashSet<>(food.addons().values()), new HashSet<>(item.addons()));
            assertFalse(item.ingredients().isEmpty());
            assertFalse(item.allergens().isEmpty());
            assertFalse(item.description().isBlank());
            assertFalse(item.category().isBlank());
            assertTrue(item.image().startsWith("https://"));
        }
    }
}