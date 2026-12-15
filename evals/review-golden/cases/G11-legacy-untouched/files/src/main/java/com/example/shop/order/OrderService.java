package com.example.shop.order;

import com.example.shop.common.BusinessException;
import com.example.shop.common.CurrentUser;
import com.example.shop.common.ErrorCode;
import com.example.shop.product.ProductRepository;
import java.util.List;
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

    /** 查詢單筆訂單（REQ-2.1）。 */
    @Transactional(readOnly = true)
    public OrderView get(long id) {
        return orders.findById(id)
                .map(OrderView::of)
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, ErrorCode.ORDER_NOT_FOUND));
    }

    /** 自己的訂單清單，新到舊（REQ-2.3、design D3）。 */
    @Transactional(readOnly = true)
    public List<OrderView> listMine() {
        return orders.findByUserIdOrderByCreatedAtDesc(CurrentUser.id()).stream()
                .map(OrderView::of)
                .toList();
    }
}
