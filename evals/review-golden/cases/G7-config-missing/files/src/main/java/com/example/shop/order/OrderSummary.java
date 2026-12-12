package com.example.shop.order;

import java.time.LocalDateTime;

/** 訂單清單的一列；不含收件人個資。 */
public record OrderSummary(long id, String orderNo, OrderStatus status, LocalDateTime createdAt) {

    static OrderSummary of(Order o) {
        return new OrderSummary(o.getId(), o.getOrderNo(), o.getStatus(), o.getCreatedAt());
    }
}
