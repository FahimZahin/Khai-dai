package com.khaidai.backend.service;

import com.khaidai.backend.dto.ChefAuthRequests;
import com.khaidai.backend.dto.ChefAuthResponse;
import com.khaidai.backend.dto.ChefProfileResponse;
import com.khaidai.backend.entity.ChefSession;
import com.khaidai.backend.entity.StaffMember;
import com.khaidai.backend.entity.StaffRole;
import com.khaidai.backend.repository.ChefSessionRepository;
import com.khaidai.backend.repository.StaffRepository;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class WaiterAuthService {

    private static final long SESSION_HOURS = 12;

    private final StaffRepository staffRepository;
    private final ChefSessionRepository sessionRepository;
    private final BCryptPasswordEncoder passwordEncoder =
            new BCryptPasswordEncoder(12);

    private final SecureRandom secureRandom = new SecureRandom();

    public WaiterAuthService(
            StaffRepository staffRepository,
            ChefSessionRepository sessionRepository
    ) {
        this.staffRepository = staffRepository;
        this.sessionRepository = sessionRepository;
    }

    @Transactional
    public ChefAuthResponse login(ChefAuthRequests.LoginRequest request) {

        if (request == null ||
                request.username() == null ||
                request.password() == null ||
                request.username().isBlank() ||
                request.password().isBlank()) {
            throw unauthorized();
        }

        StaffMember staff = staffRepository
                .findByUsernameIgnoreCase(request.username().trim())
                .orElseThrow(this::unauthorized);

        if (!staff.isActive() ||
                staff.getRole() != StaffRole.WAITER ||
                staff.getPasswordHash() == null ||
                !passwordEncoder.matches(
                        request.password(),
                        staff.getPasswordHash()
                )) {
            throw unauthorized();
        }

        // Remove expired sessions for this waiter.
        sessionRepository.deleteByExpiresAtBefore(Instant.now());

        byte[] randomBytes = new byte[32];
        secureRandom.nextBytes(randomBytes);

        String rawToken = Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(randomBytes);

        Instant expiresAt = Instant.now().plus(SESSION_HOURS, ChronoUnit.HOURS);

        sessionRepository.save(
                new ChefSession(
                        staff.getId(),
                        hashToken(rawToken),
                        expiresAt
                )
        );

        return new ChefAuthResponse(
                rawToken,
                "Bearer",
                expiresAt,
                staff.getId(),
                staff.getName(),
                staff.getUsername(),
                staff.getRole().name()
        );
    }

    @Transactional(readOnly = true)
    public ChefProfileResponse authenticate(String authorization) {

        String token = extractToken(authorization);
        String tokenHash = hashToken(token);

        ChefSession session = sessionRepository.findByTokenHash(tokenHash)
                .filter(value -> value.getExpiresAt().isAfter(Instant.now()))
                .orElseThrow(this::unauthorized);

        StaffMember staff = staffRepository.findById(session.getStaffId())
                .filter(StaffMember::isActive)
                .filter(value -> value.getRole() == StaffRole.WAITER)
                .orElseThrow(this::unauthorized);

        return new ChefProfileResponse(
                staff.getId(),
                staff.getName(),
                staff.getUsername(),
                staff.getRole().name()
        );
    }

    @Transactional
    public void logout(String authorization) {

        String token = extractToken(authorization);

        sessionRepository.deleteByTokenHash(hashToken(token));
    }

    private String extractToken(String authorization) {

        if (authorization == null ||
                !authorization.startsWith("Bearer ")) {
            throw unauthorized();
        }

        String token = authorization.substring(7).trim();

        if (token.length() < 40 || token.length() > 100) {
            throw unauthorized();
        }

        return token;
    }

    private String hashToken(String token) {

        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");

            byte[] hash = digest.digest(
                    token.getBytes(StandardCharsets.UTF_8)
            );

            return HexFormat.of().formatHex(hash);

        } catch (Exception exception) {
            throw new IllegalStateException(
                    "Unable to process authentication token.",
                    exception
            );
        }
    }

    private ResponseStatusException unauthorized() {

        return new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Invalid username, password or session."
        );
    }
}