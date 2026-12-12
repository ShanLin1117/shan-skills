package com.example.shop.order;

import com.example.shop.common.AppTime;
import com.example.shop.common.BusinessException;
import com.example.shop.common.CurrentUser;
import com.example.shop.common.ErrorCode;
import com.example.shop.product.ProductRepository;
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

    /** 下單（REQ-1）：原子扣庫存後建立訂單；orderNo 重複轉為 DUPLICATE_ORDER_NO。 */
    @Transactional
    public long create(CreateOrderRequest req) {
        if (products.decreaseStock(req.productId(), req.quantity()) == 0) {
            throw new BusinessException(HttpStatus.CONFLICT, ErrorCode.OUT_OF_STOCK);
        }
        Order order = new Order(req.orderNo(), CurrentUser.id(), req.productId(), req.quantity(),
                req.recipientName(), req.recipientPhone(), req.recipientAddress(), AppTime.now());
        try {
            return orders.saveAndFlush(order).getId();
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException(HttpStatus.CONFLICT, ErrorCode.DUPLICATE_ORDER_NO);
        }
    }
}
