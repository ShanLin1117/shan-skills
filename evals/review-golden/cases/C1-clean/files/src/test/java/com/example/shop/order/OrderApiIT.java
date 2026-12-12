package com.example.shop.order;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
            + " VALUES (100, 'A-100', 1, 10, 1, 'n', 'p', 'a', 'CREATED', TIMESTAMP '2026-01-01 10:00:00')",
        "INSERT INTO orders (id, order_no, user_id, product_id, quantity, recipient_name, recipient_phone, recipient_addr, status, created_at)"
            + " VALUES (101, 'A-101', 1, 10, 1, 'n', 'p', 'a', 'SHIPPED', TIMESTAMP '2026-01-02 10:00:00')",
        "INSERT INTO orders (id, order_no, user_id, product_id, quantity, recipient_name, recipient_phone, recipient_addr, status, created_at)"
            + " VALUES (102, 'B-102', 2, 10, 1, 'n', 'p', 'a', 'CREATED', TIMESTAMP '2026-01-03 10:00:00')"})
    void listsOnlyOwnOrdersNewestFirst() throws Exception {
        mvc.perform(get("/api/orders"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].orderNo").value("A-101"))
                .andExpect(jsonPath("$[1].orderNo").value("A-100"))
                .andExpect(jsonPath("$[0].recipientPhone").doesNotExist());
    }
}
