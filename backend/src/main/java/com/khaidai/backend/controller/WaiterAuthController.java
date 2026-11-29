package com.khaidai.backend.controller;

import com.khaidai.backend.dto.ChefAuthRequests;
import com.khaidai.backend.dto.ChefAuthResponse;
import com.khaidai.backend.dto.ChefProfileResponse;
import com.khaidai.backend.service.WaiterAuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/waiter/auth")
@CrossOrigin(originPatterns = {
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class WaiterAuthController {

    private final WaiterAuthService waiterAuthService;

    public WaiterAuthController(WaiterAuthService waiterAuthService) {
        this.waiterAuthService = waiterAuthService;
    }

    @PostMapping("/login")
    public ChefAuthResponse login(
            @RequestBody ChefAuthRequests.LoginRequest request
    ) {
        return waiterAuthService.login(request);
    }

    @GetMapping("/me")
    public ChefProfileResponse me(
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        return waiterAuthService.authenticate(authorization);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        waiterAuthService.logout(authorization);
        return ResponseEntity.noContent().build();
    }
}