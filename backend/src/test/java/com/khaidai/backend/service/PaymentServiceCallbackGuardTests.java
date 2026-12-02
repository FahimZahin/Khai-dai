package com.khaidai.backend.service;

import com.khaidai.backend.entity.Payment;
import com.khaidai.backend.entity.PaymentMethod;
import com.khaidai.backend.entity.PaymentStatus;
import com.khaidai.backend.repository.OrderRepository;
import com.khaidai.backend.repository.PaymentRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PaymentServiceCallbackGuardTests {

    private PaymentRepository paymentRepository;
    private PaymentService paymentService;

    @BeforeEach
    void setUp() {
        paymentRepository = mock(PaymentRepository.class);

        paymentService = new PaymentService(
                mock(OrderRepository.class),
                paymentRepository
        );
    }

    @Test
    void rejectsMissingTransactionId() {
        MultiValueMap<String, String> params =
                new LinkedMultiValueMap<>();

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> paymentService.handleGatewayCallback(
                        params, "success"
                )
        );

        assertEquals(400, exception.getStatusCode().value());
        verifyNoInteractions(paymentRepository);
    }

    @Test
    void rejectsUnsupportedCallbackType() {
        MultiValueMap<String, String> params =
                new LinkedMultiValueMap<>();

        params.add("tran_id", "KDTEST123");

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> paymentService.handleGatewayCallback(
                        params, "unknown"
                )
        );

        assertEquals(400, exception.getStatusCode().value());
        verifyNoInteractions(paymentRepository);
    }

    @Test
    void rejectsUnknownTransaction() {
        MultiValueMap<String, String> params =
                new LinkedMultiValueMap<>();

        params.add("tran_id", "KDUNKNOWN123");

        when(paymentRepository.findByTransactionId("KDUNKNOWN123"))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> paymentService.handleGatewayCallback(
                        params, "success"
                )
        );

        assertEquals(404, exception.getStatusCode().value());
    }

    @Test
    void rejectsCashPaymentCallback() {
        MultiValueMap<String, String> params =
                new LinkedMultiValueMap<>();

        params.add("tran_id", "KDCASH123");

        Payment payment = new Payment();
        payment.setTransactionId("KDCASH123");
        payment.setPaymentMethod(PaymentMethod.CASH);
        payment.setStatus(PaymentStatus.PENDING);

        when(paymentRepository.findByTransactionId("KDCASH123"))
                .thenReturn(Optional.of(payment));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> paymentService.handleGatewayCallback(
                        params, "success"
                )
        );

        assertEquals(400, exception.getStatusCode().value());

        verify(paymentRepository, never()).save(any(Payment.class));
    }
}