package com.khaidai.backend;

import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.*;
import com.khaidai.backend.service.*;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties={"khaidai.admin.api-key=station-test","sslcommerz.store-id=test","sslcommerz.store-password=test"})
@Transactional
class StationKitchenTests {
    @Autowired com.khaidai.backend.controller.StationTaskController board;
    @Autowired JdbcTemplate db;
    @Autowired EntityManager em;
    @Autowired OrderAdminService manager;
    @Autowired StationTasks tasks;
    @Autowired OrderDispatch dispatch;
    @Autowired OrderService customer;

    private StaffMember online(StaffRole role, String station) {
        var staff = new StaffMember("Shift " + UUID.randomUUID(), role, "01700000000");
        em.persist(staff);
        em.persist(new ChefSession(staff.getId(),UUID.randomUUID().toString(),Instant.now().plusSeconds(3600)));
        em.flush();
        db.update("update staff_members set kitchen_station=? where id=?",station,staff.getId());
        return staff;
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void mixedStationsCanCookAndDeliverIndependently(boolean beverageSpecialistAvailable) {
        var generalist = online(StaffRole.CHEF,null);
        var hot = online(StaffRole.CHEF,"HOT_KITCHEN");
        var drink = beverageSpecialistAvailable ? online(StaffRole.CHEF,"BEVERAGE") : generalist;
        var waiter = online(StaffRole.WAITER,null);
        var table = new RestaurantTable(219,"station-"+UUID.randomUUID());
        em.persist(table);
        var stock = new InventoryIngredient();
        stock.setName("Station test "+UUID.randomUUID()); stock.setUnit("pcs");
        stock.setReorderLevel(BigDecimal.ZERO); stock.setCurrentStock(BigDecimal.TEN); stock.setActive(true);
        em.persist(stock);
        var order = new RestaurantOrder("KD-"+UUID.randomUUID(), table, "No ice");
        for (int id : List.of(9001,9002)) {
            var recipe = new MenuRecipeIngredient(); recipe.setFoodId(id); recipe.setFoodName("Dish "+id);
            recipe.setIngredient(stock); recipe.setQuantityPerServing(BigDecimal.ONE); em.persist(recipe);
            order.addItem(new OrderItem(id,"Dish "+id,1,BigDecimal.TEN,"Mild",5,List.of()));
        }
        em.persist(new FoodStationAssignment(9002,"Drink",KitchenStation.BEVERAGE));
        em.persist(order); em.flush();
        var number=order.getOrderNumber();
        long grillId=order.getItems().get(0).getId(), drinkId=order.getItems().get(1).getId();
        manager.updateOrderStatus(number,"ACCEPTED","station-test");
        em.flush(); dispatch.assignWaitingOrders(); em.clear();
        assertTrue(tasks.board("chef",hot.getId()).stream().anyMatch(t->t.id()==grillId));
        assertTrue(tasks.board("chef",drink.getId()).stream().anyMatch(t->t.id()==drinkId));
        tasks.progress(number,grillId,"chef",hot.getId(),"COOKING");
        tasks.progress(number,drinkId,"chef",drink.getId(),"COOKING");
        tasks.progress(number,drinkId,"chef",drink.getId(),"READY");
        em.flush(); dispatch.assignWaitingOrders(); em.clear();
        assertTrue(tasks.board("waiter",waiter.getId()).stream().anyMatch(t->t.id()==drinkId));
        var coverage = board.liveCoverage("station-test");
        var busyWaiter = coverage.stream().filter(m -> m.id()==waiter.getId()).findFirst().orElseThrow();
        assertTrue(busyWaiter.online());
        assertEquals(1,busyWaiter.dishes());
        assertEquals(0,busyWaiter.orders());
        tasks.progress(number,drinkId,"waiter",waiter.getId(),"SERVED");
        var partial=customer.getOrder(number);
        assertEquals(OrderStatus.PREPARING,partial.status());
        assertEquals("SERVED",partial.items().stream().filter(i->i.foodId()==9002).findFirst().orElseThrow().kitchenState());
        tasks.progress(number,grillId,"chef",hot.getId(),"READY"); em.flush();
        assertEquals(OrderStatus.READY,customer.getOrder(number).status());
        dispatch.assignWaitingOrders(); em.clear();
        tasks.progress(number,grillId,"waiter",waiter.getId(),"SERVED");
        em.flush(); em.clear();
        assertEquals(OrderStatus.SERVED,customer.getOrder(number).status());
        assertEquals(0,em.find(InventoryIngredient.class,stock.getId()).getCurrentStock().compareTo(BigDecimal.valueOf(8)));
    }
}
