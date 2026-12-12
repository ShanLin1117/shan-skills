package com.example.shop.order;

import com.example.shop.common.BusinessException;
import com.example.shop.common.CurrentUser;
import com.example.shop.common.ErrorCode;
import com.example.shop.product.Product;
import com.example.shop.product.ProductRepository;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private final OrderRepository orders;
    private final ProductRepository products;

    public OrderService(OrderRepository orders, ProductRepository products) {
        this.orders = orders;
        this.products = products;
    }

    /** 下單（REQ-1）：檢查庫存足夠後扣減並建立訂單。 */
    @Transactional
    public long create(CreateOrderRequest req) {
        Product product = products.findById(req.productId())
                .orElseThrow(() -> new BusinessException(HttpStatus.CONFLICT, ErrorCode.OUT_OF_STOCK));
        if (product.getStock() < req.quantity()) {
            throw new BusinessException(HttpStatus.CONFLICT, ErrorCode.OUT_OF_STOCK);
        }
        product.setStock(product.getStock() - req.quantity());
        Order order = new Order(req.orderNo(), CurrentUser.id(), req.productId(), req.quantity(),
                req.recipientName(), req.recipientPhone(), req.recipientAddress(),
                LocalDateTime.now(ZoneId.of("Asia/Taipei")));
        try {
            return orders.saveAndFlush(order).getId();
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException(HttpStatus.CONFLICT, ErrorCode.DUPLICATE_ORDER_NO);
        }
    }
}
