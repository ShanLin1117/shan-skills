package com.example.shop.order;

import com.example.shop.common.BusinessException;
import com.example.shop.common.CurrentUser;
import com.example.shop.common.ErrorCode;
import com.example.shop.product.ProductRepository;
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

    /** 取消訂單（REQ-3）：以條件式更新轉換狀態（同時取消只有一筆成功），再回補庫存，兩者同一交易。 */
    @Transactional
    public void cancel(long id) {
        long userId = CurrentUser.id();
        Order order = orders.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, ErrorCode.ORDER_NOT_FOUND));
        if (orders.transition(id, userId, OrderStatus.CREATED, OrderStatus.CANCELLED) == 0) {
            throw new BusinessException(HttpStatus.CONFLICT, ErrorCode.ORDER_NOT_CANCELLABLE);
        }
        products.increaseStock(order.getProductId(), order.getQuantity());
    }
}
