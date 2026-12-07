package com.khaidai.backend.repository;

import com.khaidai.backend.entity.FoodStationAssignment;
import com.khaidai.backend.entity.KitchenStation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface FoodStationAssignmentRepository
        extends JpaRepository<FoodStationAssignment, Long> {

    Optional<FoodStationAssignment> findByFoodId(Integer foodId);

    List<FoodStationAssignment> findAllByOrderByStationAscFoodNameAsc();

    List<FoodStationAssignment> findAllByStationOrderByFoodNameAsc(
        KitchenStation station);
}
