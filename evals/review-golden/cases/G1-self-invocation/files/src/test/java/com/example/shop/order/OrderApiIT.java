package com.example.shop.order;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.jdbc.SqlMergeMode;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@SqlMergeMode(SqlMergeMode.MergeMode.MERGE)
@Sql(scripts = "/cleanup.sql", executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD)
class OrderApiIT {

    @Autowired
    MockMvc mvc;

    @Test
    @WithMockUser(username = "1")
    @Sql(statements = {
        "INSERT INTO product (id, name, stock) VALUES (10, 'pen', 5)",
        "INSERT INTO orders (id, order_no, user_id, product_id, quantity, recipient_name, recipient_phone, recipient_addr, status, created_at)"
            + " VALUES (100, 'A-100', 1, 10, 2, 'n', 'p', 'a', 'SHIPPED', now())"})
    void shippedOrderCannotBeCancelled() throws Exception {
        mvc.perform(post("/api/orders/100/cancel"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ORDER_NOT_CANCELLABLE"));
    }
}
