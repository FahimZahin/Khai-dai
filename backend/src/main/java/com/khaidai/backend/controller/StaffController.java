package com.khaidai.backend.controller;

import com.khaidai.backend.dto.StaffRequests;
import com.khaidai.backend.dto.StaffResponse;
import com.khaidai.backend.service.StaffService;

import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/admin/staff")
@CrossOrigin(
        originPatterns = {
                "http://localhost:*",
                "http://127.0.0.1:*",
                "http://192.168.*:*",
                "http://10.*:*",
                "http://172.*:*"
        }
)
public class StaffController {

    private final StaffService staffService;

    public StaffController(StaffService staffService) {
        this.staffService = staffService;
    }

    @GetMapping
    public List<StaffResponse> getStaff(
            @RequestHeader(value = "X-Admin-Key", required = false)
            String adminKey
    ) {
        return staffService.getStaff(adminKey);
    }

    @PostMapping
    public StaffResponse createStaff(
            @RequestHeader(value = "X-Admin-Key", required = false)
            String adminKey,
            @RequestBody StaffRequests.CreateStaffRequest request
    ) {
        return staffService.createStaff(request, adminKey);
    }

    @PatchMapping("/{id}")
    public StaffResponse updateStaff(
            @PathVariable Long id,
            @RequestHeader(value = "X-Admin-Key", required = false)
            String adminKey,
            @RequestBody StaffRequests.UpdateStaffRequest request
    ) {
        return staffService.updateStaff(id, request, adminKey);
    }

    @PutMapping("/{id}/credentials")
    public StaffResponse setCredentials(
            @PathVariable Long id,
            @RequestHeader(value = "X-Admin-Key", required = false)
            String adminKey,
            @RequestBody StaffRequests.SetCredentialsRequest request
    ) {
        return staffService.setCredentials(id, request, adminKey);
    }

    @PatchMapping("/{id}/active")
    public StaffResponse setActive(
            @PathVariable Long id,
            @RequestHeader(value = "X-Admin-Key", required = false)
            String adminKey,
            @RequestBody StaffRequests.ActiveRequest request
    ) {
        return staffService.setActive(id, request, adminKey);
    }
}