package com.example.shop.order;

import java.time.LocalDateTime;

public record OrderDetail(long id, String orderNo, long productId, int quantity,
        String recipientName, String recipientPhone, String recipientAddress,
        OrderStatus status, LocalDateTime createdAt) {
}
