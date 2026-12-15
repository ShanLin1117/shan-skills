package com.example.shop.order;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.LocalDateTime;

@Entity
@Table(name = "orders")
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_no")
    private String orderNo;

    private long userId;
    private long productId;
    private int quantity;
    private String recipientName;
    private String recipientPhone;

    @Column(name = "recipient_addr")
    private String recipientAddress;

    @Enumerated(EnumType.STRING)
    private OrderStatus status;

    private LocalDateTime createdAt;

    /** 樂觀鎖：同一筆訂單同時被改時，後提交的會失敗。 */
    @Version
    private long version;

    protected Order() {
    }

    public Order(String orderNo, long userId, long productId, int quantity,
            String recipientName, String recipientPhone, String recipientAddress, LocalDateTime createdAt) {
        this.orderNo = orderNo;
        this.userId = userId;
        this.productId = productId;
        this.quantity = quantity;
        this.recipientName = recipientName;
        this.recipientPhone = recipientPhone;
        this.recipientAddress = recipientAddress;
        this.status = OrderStatus.CREATED;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public String getOrderNo() { return orderNo; }
    public long getUserId() { return userId; }
    public long getProductId() { return productId; }
    public int getQuantity() { return quantity; }
    public OrderStatus getStatus() { return status; }
    public LocalDateTime getCreatedAt() { return createdAt; }

    public void markCancelled() {
        this.status = OrderStatus.CANCELLED;
    }
}
