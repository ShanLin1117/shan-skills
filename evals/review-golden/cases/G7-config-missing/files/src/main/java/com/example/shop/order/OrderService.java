package com.example.shop.order;

import com.example.shop.common.CurrentUser;
import com.example.shop.product.ProductRepository;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private final OrderRepository orders;
    private final ProductRepository products;
    private final int listLimit;

    public OrderService(OrderRepository orders, ProductRepository products,
            @Value("${shop.order.list-limit}") int listLimit) {
        this.orders = orders;
        this.products = products;
        this.listLimit = listLimit;
    }

    /** 自己的訂單清單，新到舊（REQ-2.3）；筆數上限由設定決定，避免一次載入過多。 */
    @Transactional(readOnly = true)
    public List<OrderSummary> listMine() {
        return orders.findByUserIdOrderByCreatedAtDesc(CurrentUser.id()).stream()
                .limit(listLimit)
                .map(OrderSummary::of)
                .toList();
    }
}
