package com.khaidai.backend.controller;

import com.khaidai.backend.dto.StaffRequests;
import com.khaidai.backend.dto.TableAssignmentResponse;
import com.khaidai.backend.service.TableAssignmentService;

import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/tables")
@CrossOrigin(originPatterns = {
        "http://localhost:*",
        "http://127.0.0.1:*",
        "http://192.168.*:*",
        "http://10.*:*",
        "http://172.*:*"
})
public class TableAssignmentController {

    private final TableAssignmentService tableAssignmentService;

    public TableAssignmentController(
            TableAssignmentService tableAssignmentService
    ) {
        this.tableAssignmentService = tableAssignmentService;
    }

    @GetMapping("/assignments")
    public List<TableAssignmentResponse> getAssignments(
            @RequestHeader(value = "X-Admin-Key", required = false)
            String adminKey
    ) {
        return tableAssignmentService.getAssignments(adminKey);
    }

    @PatchMapping("/{tableNumber}/waiter")
    public TableAssignmentResponse assignWaiter(
            @PathVariable Integer tableNumber,
            @RequestHeader(value = "X-Admin-Key", required = false)
            String adminKey,
            @RequestBody(required = false)
            StaffRequests.AssignWaiterRequest request
    ) {
        return tableAssignmentService.assignWaiter(
                tableNumber, request, adminKey
        );
    }
}