package com.example.shop.order;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record CreateOrderRequest(
        @NotBlank String orderNo,
        long productId,
        @Positive int quantity,
        @NotBlank String recipientName,
        @NotBlank String recipientPhone,
        @NotBlank String recipientAddress,
        @NotNull Channel channel) {
}
