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

@SpringBootTest(properties={"KHAIDAI_PACKING_FEE=0","khaidai.admin.api-key=station-test","sslcommerz.store-id=test","sslcommerz.store-password=test"})
@Transactional
class StationKitchenTests {

    @Autowired
    com.khaidai.backend.controller.CounterController counter;

    @org.junit.jupiter.api.Test
    void managerParcel() {

        var items = List.of(
            new com.khaidai.backend.dto.CreateOrderRequest.ItemRequest(
                1,1,"Medium",List.of()
            )
        );

        var sale =
            new com.khaidai.backend.controller.CounterController.Sale(
                "01700-000000",
                "",
                "",
                0,
                BigDecimal.valueOf(320),
                items
            );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> counter.confirm("wrong",sale)
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> counter.confirm(
                "station-test",
                new com.khaidai.backend.controller.CounterController.Sale(
                    "",
                    "",
                    "",
                    0,
                    BigDecimal.valueOf(320),
                    items
                )
            )
        );

        var stock = new InventoryIngredient();

        stock.setName("Counter " + UUID.randomUUID());
        stock.setUnit("pcs");
        stock.setReorderLevel(BigDecimal.ZERO);
        stock.setCurrentStock(BigDecimal.TEN);
        stock.setActive(true);

        em.persist(stock);

        var recipe = new MenuRecipeIngredient();

        recipe.setIngredient(stock);
        recipe.setFoodId(1);
        recipe.setFoodName("Chicken Biryani");
        recipe.setQuantityPerServing(BigDecimal.ONE);

        em.persist(recipe);
        em.flush();

        var slip = counter.confirm("station-test",sale);

        var row = customer.getOrder(slip.orderNumber());

        assertNull(row.tableNumber());

        assertEquals(
            OrderStatus.ACCEPTED,
            row.status()
        );

        assertEquals(
            "01700000000",
            em.find(RestaurantOrder.class,row.id()).parcelPhone
        );

        assertNotNull(slip.pickupCode());
    }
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

    private String session(StaffMember member) throws Exception {
        String token = UUID.randomUUID().toString() + UUID.randomUUID();
        byte[] bytes = java.security.MessageDigest.getInstance("SHA-256")
            .digest(token.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        em.persist(new ChefSession(member.getId(),java.util.HexFormat.of().formatHex(bytes),Instant.now().plusSeconds(3600)));
        em.flush();
        return "Bearer "+token;
    }

    @org.junit.jupiter.api.Test
    void waiterCanPauseFinishOrHandOverAndAcknowledgementIsIdempotent() throws Exception {
        var first=online(StaffRole.WAITER,null);
        var second=online(StaffRole.WAITER,null);
        String firstToken=session(first), secondToken=session(second);
        var table=new RestaurantTable(215,"handover-"+UUID.randomUUID());
        em.persist(table);
        var call=new TableServiceRequest(table,TableServiceRequestType.CALL_WAITER);
        call.assignTo(first); em.persist(call); em.flush();
        board.availability("waiter",firstToken,new com.khaidai.backend.controller.StationTaskController.Availability(true));
        assertTrue(board.paused("waiter",firstToken));
        assertThrows(org.springframework.web.server.ResponseStatusException.class,()->board.acknowledge(call.getId(),secondToken));
        board.acknowledge(call.getId(),firstToken); em.clear();
        var received=em.find(TableServiceRequest.class,call.getId()).getAcknowledgedAt();
        assertNotNull(received);
        board.acknowledge(call.getId(),firstToken); em.clear();
        assertEquals(received,em.find(TableServiceRequest.class,call.getId()).getAcknowledgedAt());
        board.handover("waiter",firstToken); em.clear();
        var released=em.find(TableServiceRequest.class,call.getId());
        assertNull(released.getAssignedWaiter()); assertNull(released.getAcknowledgedAt());
    }

    @org.junit.jupiter.api.Test
    void chefHandoverPreservesCookingStateAndTransfersOwnership() throws Exception {
        var chef = online(StaffRole.CHEF,"HOT_KITCHEN");
        String token = session(chef);
        var table = new RestaurantTable(217,"transfer-"+UUID.randomUUID());
        em.persist(table);
        var order = new RestaurantOrder("KD-"+UUID.randomUUID(),table,"");
        var dish = new OrderItem(9001,"Rice",1,BigDecimal.TEN,"Mild",5,List.of());
        dish.route(KitchenStation.HOT_KITCHEN);
        dish.startTask();
        order.addItem(dish);
        order.setStatus(OrderStatus.PREPARING);
        order.setInventoryDeducted(true);
        em.persist(order);
        em.flush();
        dispatch.assignWaitingOrders();
        em.clear();
        assertEquals(chef.getId(),em.find(OrderItem.class,dish.getId()).getTaskChef());
        var replacement = online(StaffRole.CHEF,null);
        board.handover("chef",token);
        dispatch.assignWaitingOrders();
        em.clear();
        var transferred = em.find(OrderItem.class,dish.getId());
        assertEquals(replacement.getId(),transferred.getTaskChef());
        assertEquals("COOKING",transferred.getTaskState());
        tasks.progress(order.getOrderNumber(),dish.getId(),"chef",replacement.getId(),"READY");
        em.flush();
        assertEquals(OrderStatus.READY,customer.getOrder(order.getOrderNumber()).status());
    }

    @org.junit.jupiter.api.Test
    void balanceStationQueue() {

        var lead=online(
            StaffRole.CHEF,
            "HOT_KITCHEN"
        );

        var table=new RestaurantTable(
            227,
            "balance-"+UUID.randomUUID()
        );

        em.persist(table);

        var order=new RestaurantOrder(
            "KD-"+UUID.randomUUID(),
            table,
            ""
        );

        for(int m:List.of(10,8,2)) {

            var line=new OrderItem(
                9100+m,
                "Dish "+m,
                1,
                BigDecimal.TEN,
                "Mild",
                m,
                List.of()
            );

            line.route(KitchenStation.HOT_KITCHEN);

            if(m==10) {
                line.startTask();
            }

            order.addItem(line);
        }

        order.setStatus(OrderStatus.PREPARING);

        em.persist(order);
        em.flush();

        // Initially only one qualified chef.
        dispatch.assignWaitingOrders();

        // Beverage specialist cannot receive hot kitchen work.
        online(
            StaffRole.CHEF,
            "BEVERAGE"
        );

        // Generalist becomes available.
        var helper=online(
            StaffRole.CHEF,
            null
        );

        // Redistribute and check repeated dispatch stability.
        dispatch.assignWaitingOrders();
        dispatch.assignWaitingOrders();

        em.clear();

        for(var line:order.getItems()) {

            var saved=em.find(
                OrderItem.class,
                line.getId()
            );

            assertEquals(
                line.getPreparationTimeMinutes()==8
                    ? helper.getId()
                    : lead.getId(),
                saved.getTaskChef()
            );
        }
    }

    @org.junit.jupiter.api.Test
    void shiftAttendance() throws Exception {

        var person=online(StaffRole.CHEF,null);

        var token=session(person);

        board.punch("chef",token,"in");

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->board.punch("chef",token,"in")
        );

        board.punch("chef",token,"break");

        assertTrue(
            board.paused("chef",token)
        );

        assertEquals(
            "BREAK",
            board.clock("chef",token).get("phase")
        );

        board.punch("chef",token,"resume");

        assertFalse(
            board.paused("chef",token)
        );

        board.punch("chef",token,"out");

        assertEquals(
            "OFF",
            board.clock("chef",token).get("phase")
        );

        var day=java.time.LocalDate.now(
            java.time.ZoneId.of("Asia/Dhaka")
        ).toString();

        assertEquals(
            3L,
            board.periods("station-test",day)
                .stream()
                .filter(p->
                    p.worker()==person.getId()
                    && p.stop()!=null
                )
                .count()
        );
    }

    @org.junit.jupiter.api.Test
    void rosterPrivacy() throws Exception {

        var t=session(
            online(StaffRole.CHEF,null)
        );

        var w=online(
            StaffRole.WAITER,
            null
        );

        var token=session(w);

        String d=java.time.LocalDate.now()
            .plusDays(3)
            .toString();

        var plan=
            new com.khaidai.backend.controller.StationTaskController.Plan(
                w.getId(),
                d,
                "09:00",
                "17:00"
            );

        board.schedule(
            "station-test",
            plan
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->board.schedule(
                "station-test",
                plan
            )
        );

        var id=board.roster(
            "waiter",
            token,
            null,
            d
        ).get(0).id();

        assertTrue(
            board.roster(
                "chef",
                t,
                null,
                d
            ).isEmpty()
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            ()->board.leaveAction(
                "chef",
                t,
                null,
                id,
                "REQUEST"
            )
        );

        board.leaveAction(
            "waiter",
            token,
            null,
            id,
            "REQUEST"
        );

        board.leaveAction(
            "admin",
            null,
            "station-test",
            id,
            "PAID"
        );

        assertEquals(
            "PAID",
            board.roster(
                "waiter",
                token,
                null,
                d
            ).get(0).decision()
        );
    }

    @Autowired ReservationService bookings;

    @org.junit.jupiter.api.Test
    void checkedInDepartureQueuesOnce() {

        var table = new RestaurantTable(
            319,"departure-"+UUID.randomUUID()
        );

        em.persist(table);
        em.flush();

        db.update("""
            insert into reservations(
                table_id,customer_name,customer_phone,
                party_size,reservation_start,
                reservation_end,duration_minutes,
                status,created_at,updated_at,checked_in_at
            )
            values(
                ?,'Guest','01700000000',2,
                current_timestamp,current_timestamp,60,
                'CONFIRMED',current_timestamp,
                current_timestamp,current_timestamp
            )
            """,table.getId());

        long id = db.queryForObject(
            "select id from reservations where table_id=?",
            Long.class,
            table.getId()
        );

        var done =
            new com.khaidai.backend.dto.ReservationRequests.UpdateStatusRequest(
                ReservationStatus.COMPLETED
            );

        bookings.updateStatus(id,done,"station-test");
        bookings.updateStatus(id,done,"station-test");

        assertEquals(
            1,
            db.queryForObject(
                "select count(*) from table_cleaning where table_id=?",
                Integer.class,
                table.getId()
            )
        );
    }

    @org.junit.jupiter.api.Test
    void cleaningAssignmentAndReady() throws Exception {

        var waiter = online(StaffRole.WAITER,null);
        String token = session(waiter);

        em.persist(
            new RestaurantTable(
                317,"clean-"+UUID.randomUUID()
            )
        );

        em.flush();

        assertTrue(
            board.adminCleaning("station-test")
                .stream()
                .anyMatch(t ->
                    t.number()==317 &&
                    t.job()==null
                )
        );

        board.requestCleaning(317,"station-test");

        assertTrue(
            board.adminCleaning("station-test")
                .stream()
                .anyMatch(t ->
                    t.number()==317 &&
                    t.job()!=null
                )
        );

        dispatch.assignWaitingOrders();

        var row = board.cleaning("waiter",null,token)
            .stream()
            .filter(t -> t.number()==317)
            .findFirst()
            .orElseThrow();

        board.ready("waiter",row.job(),null,token);

        assertTrue(
            board.cleaning("waiter",null,token).isEmpty()
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> board.ready("waiter",row.job(),null,token)
        );
    }

    @org.junit.jupiter.api.Test
    void takeawayNeedsNoTableAndRequiresPaidPickup() throws Exception {
        var chef = online(StaffRole.CHEF,null);
        var waiter = online(StaffRole.WAITER,null);

        var stock = new InventoryIngredient();
        stock.setName("Parcel test "+UUID.randomUUID());
        stock.setUnit("pcs");
        stock.setReorderLevel(BigDecimal.ZERO);
        stock.setCurrentStock(BigDecimal.TEN);
        stock.setActive(true);
        em.persist(stock);

        var recipe = new MenuRecipeIngredient();
        recipe.setIngredient(stock);
        recipe.setFoodId(1);
        recipe.setFoodName("Chicken Biryani");
        recipe.setQuantityPerServing(BigDecimal.ONE);
        em.persist(recipe);
        em.flush();

        var items = List.of(
            new com.khaidai.backend.dto.CreateOrderRequest.ItemRequest(
                1,1,"Medium",List.of()
            )
        );

        var order = customer.createOrder(
            new com.khaidai.backend.dto.CreateOrderRequest(
                new com.khaidai.backend.dto.CreateOrderRequest.Pickup("Test","01700000000",null,0),true,null,null,null,"Pack separately",PaymentMethod.CASH,items
            )
        );

        assertNull(order.tableNumber());
        assertEquals(OrderStatus.PENDING,order.status());

        String number = order.orderNumber();

        manager.updateOrderStatus(number,"ACCEPTED","station-test");

        em.find(RestaurantOrder.class,order.id())
            .plan(Instant.now().plusSeconds(600));

        em.flush();
        dispatch.assignWaitingOrders();
        em.clear();

        assertTrue(
            tasks.board("manager",0)
                .stream()
                .noneMatch(x -> x.orderNumber().equals(number))
        );

        em.find(RestaurantOrder.class,order.id())
            .plan(Instant.now().minusSeconds(1));
        em.flush();

        dispatch.assignWaitingOrders();
        em.clear();

        var ticket = tasks.board("chef",chef.getId()).stream()
            .filter(t -> t.orderNumber().equals(number))
            .findFirst().orElseThrow();

        tasks.progress(number,ticket.id(),"chef",chef.getId(),"COOKING");
        em.flush();
        em.clear();

        var cooking=tasks.board("manager",0).stream()
            .filter(x->x.id()==ticket.id())
            .findFirst()
            .orElseThrow();

        assertNotNull(cooking.started());

        assertNotNull(
            customer.getOrder(number)
                .items()
                .get(0)
                .cookStarted()
        );
        assertTrue(cooking.minutes()>0);

        tasks.progress(number,ticket.id(),"chef",chef.getId(),"READY");

        em.flush();

        assertTrue(board.pace("station-test").stream()
            .anyMatch(x->x.id()==chef.getId() && x.onTime()==1));

        em.flush();
        dispatch.assignWaitingOrders();
        em.clear();

        assertTrue(tasks.board("waiter",waiter.getId()).stream()
            .noneMatch(t -> t.orderNumber().equals(number)));

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> manager.updateOrderStatus(number,"SERVED","station-test")
        );

        manager.markCashPaymentAsPaid(number,"station-test");
        assertNull(customer.getOrder(number).pickupCode());

        assertTrue(
            order.pickupCode().matches("[A-F0-9]{10}")
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> manager.updateOrderStatus(
                number,
                "SERVED",
                "station-test",
                "invalid"
            )
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> manager.updateOrderStatus(
                number,
                "SERVED",
                "station-test"
            )
        );

        manager.updateOrderStatus(
            number,
            "SERVED",
            "station-test",
            order.pickupCode()
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> manager.updateOrderStatus(
                number,
                "SERVED",
                "station-test",
                order.pickupCode()
            )
        );

        em.flush();
        em.clear();

        assertEquals(OrderStatus.SERVED,customer.getOrder(number).status());

        assertEquals(
            0,
            em.find(InventoryIngredient.class,stock.getId())
                .getCurrentStock()
                .compareTo(BigDecimal.valueOf(9))
        );
    }

    @org.junit.jupiter.api.Test
    void takeawayOnlineAndTableValidation() {
        var items = List.of(
            new com.khaidai.backend.dto.CreateOrderRequest.ItemRequest(
                1,1,"Medium",List.of()
            )
        );

        var order = customer.createOrder(
            new com.khaidai.backend.dto.CreateOrderRequest(
                new com.khaidai.backend.dto.CreateOrderRequest.Pickup("Test","01700000000",null,0),true,null,null,null,null,PaymentMethod.SSLCOMMERZ,items
            )
        );

        assertEquals(OrderStatus.AWAITING_PAYMENT,order.status());

        assertNotNull(order.pickupAt());

        var later = java.time.Instant.now().plusSeconds(7200);

        var scheduled = customer.createOrder(
            new com.khaidai.backend.dto.CreateOrderRequest(
                new com.khaidai.backend.dto.CreateOrderRequest.Pickup("Test","01700000000",later,0),
                true,null,null,null,null,
                PaymentMethod.CASH,
                items
            )
        );

        assertTrue(
            em.find(RestaurantOrder.class,scheduled.id()).held()
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> customer.createOrder(
                new com.khaidai.backend.dto.CreateOrderRequest(
                    new com.khaidai.backend.dto.CreateOrderRequest.Pickup("Test","01700000000",null,99),
                    true,null,null,null,null,
                    PaymentMethod.CASH,
                    items
                )
            )
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> customer.createOrder(
                new com.khaidai.backend.dto.CreateOrderRequest(
                    null,false,null,null,null,null,PaymentMethod.CASH,items
                )
            )
        );

        assertThrows(
            org.springframework.web.server.ResponseStatusException.class,
            () -> customer.createOrder(
                new com.khaidai.backend.dto.CreateOrderRequest(
                    new com.khaidai.backend.dto.CreateOrderRequest.Pickup("Test","01700000000",null,0),true,null,"KR-test",null,null,PaymentMethod.CASH,items
                )
            )
        );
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
