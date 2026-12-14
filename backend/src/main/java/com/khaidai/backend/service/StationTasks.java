package com.khaidai.backend.service;

import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.OrderRepository;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class StationTasks {
    private final OrderRepository orders;
    private final OrderInventoryService inventory;

    public StationTasks(OrderRepository orders, OrderInventoryService inventory) {
        this.orders = orders;
        this.inventory = inventory;
    }

    public record Ticket(long id, String orderNumber, Integer tableNumber, String dish, int quantity,
        String spice, List<String> extras, String note, KitchenStation station, String state,
        Long chef, Long waiter, Instant started, int minutes, Instant readySince, boolean shared) {}

    @Transactional(readOnly = true)
    public List<Ticket> board(String role, long actor) {
        Instant cutoff = Instant.now().minusSeconds(120);
        return orders.findAllByStatusInOrderByCreatedAtDesc(List.of(OrderStatus.ACCEPTED,
            OrderStatus.PREPARING, OrderStatus.READY)).stream().filter(o -> !o.held()).flatMap(order -> order.getItems().stream()
            .filter(i -> i.getStation() != null)
            .filter(i -> switch (role) {
                case "manager" -> true;
                case "chef" -> Objects.equals(i.getTaskChef(), actor) &&
                    List.of("QUEUED","COOKING").contains(i.getTaskState());
                case "waiter" -> !order.isTakeaway() && "READY".equals(i.getTaskState()) &&
                    (Objects.equals(i.getTaskWaiter(), actor) || !i.getPickupSince().isAfter(cutoff));
                default -> false;
            }).map(i -> new Ticket(i.getId(), order.getOrderNumber(), order.tableNumber(),
                i.getFoodName(), i.getQuantity(), i.getSpiceLevel(),
                i.getSelectedAddons().stream().map(OrderItemAddon::getName).toList(), order.getCustomerNote(),
                i.getStation(), i.getTaskState(), i.getTaskChef(), i.getTaskWaiter(), i.getCookStarted(), i.getPreparationTimeMinutes(), i.getPickupSince(),
                !order.isTakeaway() && "READY".equals(i.getTaskState()) && !i.getPickupSince().isAfter(cutoff))))
            .toList();
    }

    @Transactional
    public void progress(String number, long id, String role, long actor, String next) {
        RestaurantOrder order = orders.findByOrderNumberForUpdate(number)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (order.held()) throw conflict();

        OrderItem item = order.getItems().stream().filter(i -> i.getId() == id && i.getStation() != null)
            .findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (!List.of(OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY).contains(order.getStatus()))
            throw conflict();
        Instant now = Instant.now();
        if ("chef".equals(role) && Objects.equals(item.getTaskChef(), actor)) {
            if ("QUEUED".equals(item.getTaskState()) && "COOKING".equals(next)) {
                if (!order.isInventoryDeducted()) inventory.deductForOrder(order);
                item.startTask();
            } else if ("COOKING".equals(item.getTaskState()) && "READY".equals(next)) {
                item.finishTask(now);
            } else throw conflict();
        } else if (!order.isTakeaway() && "waiter".equals(role) && "SERVED".equals(next) && "READY".equals(item.getTaskState()) &&
                (Objects.equals(item.getTaskWaiter(), actor) || !item.getPickupSince().isAfter(now.minusSeconds(120)))) {
            item.serveTask(actor);
        } else throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This task is not available to you.");
        boolean allServed = order.getItems().stream().allMatch(i -> "SERVED".equals(i.getTaskState()));
        boolean allCooked = order.getItems().stream().allMatch(i ->
            "READY".equals(i.getTaskState()) || "SERVED".equals(i.getTaskState()));
        order.setStatus(allServed ? OrderStatus.SERVED : allCooked ? OrderStatus.READY : OrderStatus.PREPARING);
    }

    private ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Task changed. Refresh the kitchen board.");
    }
}
