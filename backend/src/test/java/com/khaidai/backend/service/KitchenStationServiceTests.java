package com.khaidai.backend.service;

import com.khaidai.backend.entity.FoodStationAssignment;
import com.khaidai.backend.entity.KitchenStation;
import com.khaidai.backend.repository.FoodStationAssignmentRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class KitchenStationServiceTests {

    private FoodStationAssignmentRepository repository;
    private KitchenStationService service;

    @BeforeEach
    void setUp() {
        repository = mock(FoodStationAssignmentRepository.class);
        service = new KitchenStationService(repository);

        ReflectionTestUtils.setField(
            service, "configuredAdminKey", "test-admin-key");
    }

    @Test
    void createsFoodStationAssignment() {
        when(repository.findByFoodId(12))
            .thenReturn(Optional.empty());

        when(repository.save(any(FoodStationAssignment.class)))
            .thenAnswer(inv -> inv.getArgument(0));

        var result = service.assign(
            12, "Chicken Biryani",
            KitchenStation.HOT_KITCHEN, "test-admin-key");

        assertEquals(12, result.getFoodId());
        assertEquals("Chicken Biryani", result.getFoodName());
        assertEquals(KitchenStation.HOT_KITCHEN, result.getStation());
    }

    @Test
    void updatesExistingFoodStationAssignment() {
        var existing = new FoodStationAssignment(
            12, "Chicken Biryani", KitchenStation.HOT_KITCHEN);

        when(repository.findByFoodId(12))
            .thenReturn(Optional.of(existing));

        when(repository.save(any(FoodStationAssignment.class)))
            .thenAnswer(inv -> inv.getArgument(0));

        var result = service.assign(
            12, "Chicken Biryani",
            KitchenStation.COLD_KITCHEN, "test-admin-key");

        assertEquals(KitchenStation.COLD_KITCHEN, result.getStation());
    }

    @Test
    void rejectsInvalidAdminKey() {
        assertThrows(ResponseStatusException.class,
            () -> service.assign(
                12, "Chicken Biryani",
                KitchenStation.HOT_KITCHEN, "wrong"));

        verify(repository, never()).save(any());
    }

    @Test
    void rejectsInvalidFoodIdAndMissingStation() {
        assertThrows(ResponseStatusException.class,
            () -> service.assign(
                0, "Chicken Biryani",
                KitchenStation.HOT_KITCHEN, "test-admin-key"));

        assertThrows(ResponseStatusException.class,
            () -> service.assign(
                12, "Chicken Biryani",
                null, "test-admin-key"));

        verify(repository, never()).save(any());
    }
}
