package com.example.shop.order;

import java.time.LocalDateTime;

public record OrderView(long id, String orderNo, long productId, int quantity, OrderStatus status,
        LocalDateTime createdAt) {

    static OrderView of(Order o) {
        return new OrderView(o.getId(), o.getOrderNo(), o.getProductId(), o.getQuantity(), o.getStatus(),
                o.getCreatedAt());
    }
}
