package com.example.shop.order;

import com.example.shop.common.CurrentUser;
import com.example.shop.product.ProductRepository;
import java.util.List;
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

    /** 自己的訂單清單，新到舊（REQ-2.3）。 */
    @Transactional(readOnly = true)
    public List<OrderSummary> listMine() {
        return orders.findByUserIdOrderByCreatedAtDesc(CurrentUser.id()).stream()
                .map(OrderSummary::of)
                .toList();
    }
}
