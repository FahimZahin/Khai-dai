package com.khaidai.backend.controller;

import com.khaidai.backend.dto.CreateTableServiceRequest;
import com.khaidai.backend.dto.TableServiceRequestResponse;
import com.khaidai.backend.service.TableServiceRequestService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@CrossOrigin(originPatterns = {
        "http://localhost:*", "http://127.0.0.1:*",
        "http://192.168.*:*", "http://10.*:*", "http://172.*:*"
})
public class TableServiceRequestController {

    private final TableServiceRequestService service;

    public TableServiceRequestController(TableServiceRequestService service) {
        this.service = service;
    }

    @PostMapping("/api/table-requests")
    public TableServiceRequestResponse create(
            @RequestBody CreateTableServiceRequest request) {
        return service.create(request);
    }

    @GetMapping("/api/table-requests/open")
    public List<TableServiceRequestResponse> openAtTable(@RequestHeader("X-Table-Token") String token) {
        return service.openAtTable(token);
    }

    @GetMapping("/api/admin/table-requests")
    public List<TableServiceRequestResponse> getAllForAdmin(
            @RequestHeader(value = "X-Admin-Key", required = false) String adminKey) {
        return service.getAllForAdmin(adminKey);
    }
    @GetMapping("/api/waiter/requests")
    public List<TableServiceRequestResponse> getActive(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return service.getActive(authorization);
    }

    @GetMapping("/api/waiter/requests/history")
    public List<TableServiceRequestResponse> getHistory(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return service.getHistory(authorization);
    }

    @PatchMapping("/api/waiter/requests/{requestId}/complete")
    public TableServiceRequestResponse complete(
            @PathVariable Long requestId,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return service.complete(requestId, authorization);
    }
}