package com.example.shop.order;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /** 擁有者限定的查詢（design D3）。 */
    Optional<Order> findByIdAndUserId(long id, long userId);

    List<Order> findByUserIdOrderByCreatedAtDesc(long userId);

    /**
     * 條件式狀態轉換：只有擁有者的、狀態為 {@code from} 的訂單會被改成 {@code to}。
     * 回傳 0 表示狀態不符；同時取消時只有一筆會成功。
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("UPDATE Order o SET o.status = :to WHERE o.id = :id AND o.userId = :userId AND o.status = :from")
    int transition(@Param("id") long id, @Param("userId") long userId,
            @Param("from") OrderStatus from, @Param("to") OrderStatus to);
}
