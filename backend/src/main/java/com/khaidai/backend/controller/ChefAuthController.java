package com.khaidai.backend.controller;

import com.khaidai.backend.dto.ChefAuthRequests;
import com.khaidai.backend.dto.ChefAuthResponse;
import com.khaidai.backend.dto.ChefProfileResponse;
import com.khaidai.backend.service.ChefAuthService;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/chef/auth")
@CrossOrigin(
    originPatterns = {
        "http://localhost:*",
        "http://127.0.0.1:*",
        "http://192.168.*:*",
        "http://10.*:*",
        "http://172.*:*"
    }
)
public class ChefAuthController {

    private final ChefAuthService chefAuthService;

    public ChefAuthController(ChefAuthService chefAuthService) {
        this.chefAuthService = chefAuthService;
    }

    @PostMapping("/login")
    public ChefAuthResponse login(
            @RequestBody ChefAuthRequests.LoginRequest request
    ) {
        return chefAuthService.login(request);
    }

    @GetMapping("/me")
    public ChefProfileResponse me(
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        return chefAuthService.authenticate(authorization);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @RequestHeader(value = "Authorization", required = false)
            String authorization
    ) {
        chefAuthService.logout(authorization);
        return ResponseEntity.noContent().build();
    }
}