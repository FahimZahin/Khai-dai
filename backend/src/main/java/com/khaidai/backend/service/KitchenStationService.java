package com.khaidai.backend.service;

import com.khaidai.backend.entity.FoodStationAssignment;
import com.khaidai.backend.entity.KitchenStation;
import com.khaidai.backend.repository.FoodStationAssignmentRepository;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

@Service
public class KitchenStationService {

    private final FoodStationAssignmentRepository repository;

    @Value("${khaidai.admin.api-key:}")
    private String configuredAdminKey;

    public KitchenStationService(
            FoodStationAssignmentRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public List<FoodStationAssignment> list(String key) {
        validate(key);
        return repository.findAllByOrderByStationAscFoodNameAsc();
    }

    @Transactional
    public FoodStationAssignment assign(
            Integer foodId,
            String foodName,
            KitchenStation station,
            String key) {

        validate(key);

        if (foodId == null || foodId < 1)
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "A valid food ID is required.");

        if (foodName == null || foodName.isBlank()
                || foodName.length() > 120)
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid food name.");

        if (station == null)
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "A kitchen station is required.");

        FoodStationAssignment assignment =
            repository.findByFoodId(foodId)
                .orElseGet(() -> new FoodStationAssignment(
                    foodId, foodName.trim(), station));

        assignment.update(foodName.trim(), station);

        return repository.save(assignment);
    }

    @Transactional
    public void remove(Integer foodId, String key) {
        validate(key);
        repository.findByFoodId(foodId)
            .ifPresent(repository::delete);
    }

    private void validate(String provided) {
        if (configuredAdminKey == null ||
                configuredAdminKey.isBlank())
            throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Admin API key is not configured.");

        if (provided == null ||
            !MessageDigest.isEqual(
                configuredAdminKey.getBytes(StandardCharsets.UTF_8),
                provided.getBytes(StandardCharsets.UTF_8)))
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Invalid admin API key.");
    }
}
