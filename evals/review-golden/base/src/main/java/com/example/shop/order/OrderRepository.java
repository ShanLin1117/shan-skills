package com.example.shop.order;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /** 擁有者限定的查詢（design D3）。 */
    Optional<Order> findByIdAndUserId(long id, long userId);

    List<Order> findByUserIdOrderByCreatedAtDesc(long userId);
}
