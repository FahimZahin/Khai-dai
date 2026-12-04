package com.khaidai.backend.controller;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class SoldOutDishAdvice {
    public static class SoldOutException extends RuntimeException {
        public SoldOutException(String dish) {
            super(dish + " is sold out. Remove it from your cart to continue.");
        }
    }

    @ExceptionHandler(SoldOutException.class)
    public ResponseEntity<Map<String,String>> soldOut(SoldOutException ex) {
        return ResponseEntity.status(409).body(Map.of("code", "SOLD_OUT", "message", ex.getMessage()));
    }
}