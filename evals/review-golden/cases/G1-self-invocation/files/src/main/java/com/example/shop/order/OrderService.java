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

    /** 取消訂單（REQ-3）。先檢查，再交給 applyCancel 在交易內處理。 */
    public void cancel(long id) {
        Order order = orders.findByIdAndUserId(id, CurrentUser.id())
                .orElseThrow(() -> new BusinessException(HttpStatus.NOT_FOUND, ErrorCode.ORDER_NOT_FOUND));
        if (order.getStatus() != OrderStatus.CREATED) {
            throw new BusinessException(HttpStatus.CONFLICT, ErrorCode.ORDER_NOT_CANCELLABLE);
        }
        applyCancel(order);
    }

    /** 狀態變更與回補庫存同一交易（REQ-3.2）。 */
    @Transactional
    public void applyCancel(Order order) {
        order.markCancelled();
        orders.save(order);
        products.increaseStock(order.getProductId(), order.getQuantity());
    }
}
