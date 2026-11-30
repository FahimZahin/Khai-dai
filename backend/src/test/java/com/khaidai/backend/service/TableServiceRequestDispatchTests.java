package com.khaidai.backend.service;

import com.khaidai.backend.entity.*;
import com.khaidai.backend.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Method;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class TableServiceRequestDispatchTests {

    private TableServiceRequestRepository requestRepository;
    private OrderRepository orderRepository;
    private TableServiceRequestService service;

    private StaffMember waiter1;
    private StaffMember waiter2;

    @BeforeEach
    void setup() {
        TableRepository tableRepository = mock(TableRepository.class);
        requestRepository = mock(TableServiceRequestRepository.class);
        StaffRepository staffRepository = mock(StaffRepository.class);
        WaiterAuthService authService = mock(WaiterAuthService.class);
        orderRepository = mock(OrderRepository.class);

        service = new TableServiceRequestService(
                tableRepository,
                requestRepository,
                staffRepository,
                authService,
                orderRepository
        );

        waiter1 = new StaffMember("Waiter 1", StaffRole.WAITER, null);
        waiter2 = new StaffMember("Waiter 2", StaffRole.WAITER, null);

        ReflectionTestUtils.setField(waiter1, "id", 6L);
        ReflectionTestUtils.setField(waiter2, "id", 7L);
    }

    private StaffMember choose(List<StaffMember> waiters, Long lastAssigned)
            throws Exception {
        Method method = TableServiceRequestService.class.getDeclaredMethod(
                "chooseAvailableWaiter", List.class, Long.class
        );
        method.setAccessible(true);
        return (StaffMember) method.invoke(service, waiters, lastAssigned);
    }

    private int priority(TableServiceRequestType type) throws Exception {
        Method method = TableServiceRequestService.class.getDeclaredMethod(
                "getPriorityRank", TableServiceRequestType.class
        );
        method.setAccessible(true);
        return (int) method.invoke(service, type);
    }

    @Test
    void selectsLeastLoadedWaiterEvenWhenBothAreBusy() throws Exception {
        when(requestRepository.countByAssignedWaiter_IdAndStatus(
                6L, TableServiceRequestStatus.OPEN)).thenReturn(2L);
        when(requestRepository.countByAssignedWaiter_IdAndStatus(
                7L, TableServiceRequestStatus.OPEN)).thenReturn(4L);

        when(orderRepository.countByRestaurantTable_AssignedWaiter_IdAndStatus(
                anyLong(), eq(OrderStatus.READY))).thenReturn(0L);

        StaffMember selected = choose(List.of(waiter1, waiter2), null);

        assertEquals(6L, selected.getId());
    }

    @Test
    void includesReadyOrdersInWorkload() throws Exception {
        when(requestRepository.countByAssignedWaiter_IdAndStatus(
                6L, TableServiceRequestStatus.OPEN)).thenReturn(1L);
        when(requestRepository.countByAssignedWaiter_IdAndStatus(
                7L, TableServiceRequestStatus.OPEN)).thenReturn(2L);

        when(orderRepository.countByRestaurantTable_AssignedWaiter_IdAndStatus(
                6L, OrderStatus.READY)).thenReturn(2L);
        when(orderRepository.countByRestaurantTable_AssignedWaiter_IdAndStatus(
                7L, OrderStatus.READY)).thenReturn(0L);

        StaffMember selected = choose(List.of(waiter1, waiter2), null);

        assertEquals(7L, selected.getId());
    }

    @Test
    void rotatesWhenWorkloadsAreEqual() throws Exception {
        when(requestRepository.countByAssignedWaiter_IdAndStatus(
                anyLong(), eq(TableServiceRequestStatus.OPEN))).thenReturn(2L);

        when(orderRepository.countByRestaurantTable_AssignedWaiter_IdAndStatus(
                anyLong(), eq(OrderStatus.READY))).thenReturn(0L);

        StaffMember selected = choose(List.of(waiter1, waiter2), 6L);

        assertEquals(7L, selected.getId());
    }

    @Test
    void returnsNullWhenNoWaiterExists() throws Exception {
        assertNull(choose(List.of(), null));
    }

    @Test
    void urgentRequestsHaveHighestPriority() throws Exception {
        assertEquals(1, priority(TableServiceRequestType.NEED_ASSISTANCE));
        assertEquals(2, priority(TableServiceRequestType.CALL_WAITER));
        assertEquals(3, priority(TableServiceRequestType.REQUEST_BILL));
        assertEquals(4, priority(TableServiceRequestType.REQUEST_WATER));
    }

    @Test
    void priorityRankingIsConsistent() throws Exception {
        assertTrue(
                priority(TableServiceRequestType.NEED_ASSISTANCE)
                < priority(TableServiceRequestType.CALL_WAITER)
        );

        assertTrue(
                priority(TableServiceRequestType.CALL_WAITER)
                < priority(TableServiceRequestType.REQUEST_BILL)
        );

        assertTrue(
                priority(TableServiceRequestType.REQUEST_BILL)
                < priority(TableServiceRequestType.REQUEST_WATER)
        );
    }
}