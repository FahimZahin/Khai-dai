package com.khaidai.backend.service;

import com.khaidai.backend.entity.StaffMember;
import com.khaidai.backend.entity.StaffRole;
import com.khaidai.backend.repository.StaffRepository;

import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class StaffDataInitializer implements CommandLineRunner {

    private final StaffRepository staffRepository;

    public StaffDataInitializer(StaffRepository staffRepository) {
        this.staffRepository = staffRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (staffRepository.count() > 0) {
            return;
        }

        for (int i = 1; i <= 5; i++) {
            staffRepository.save(
                    new StaffMember("Chef " + i, StaffRole.CHEF, null)
            );
        }

        for (int i = 1; i <= 2; i++) {
            staffRepository.save(
                    new StaffMember("Waiter " + i, StaffRole.WAITER, null)
            );
        }
    }
}