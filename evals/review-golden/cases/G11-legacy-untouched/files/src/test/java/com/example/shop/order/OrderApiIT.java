package com.example.shop.order;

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

    private static final String SEED = """
        INSERT INTO product (id, name, stock) VALUES (10, 'pen', 3);
        INSERT INTO orders (id, order_no, user_id, product_id, quantity, recipient_name, recipient_phone,
                            recipient_addr, status, created_at) VALUES
          (100, 'A-1', 1, 10, 1, 'n', 'p', 'a', 'CREATED', TIMESTAMP '2026-01-01 10:00:00'),
          (101, 'A-2', 1, 10, 1, 'n', 'p', 'a', 'CREATED', TIMESTAMP '2026-01-02 10:00:00'),
          (102, 'B-1', 2, 10, 1, 'n', 'p', 'a', 'CREATED', TIMESTAMP '2026-01-03 10:00:00');
        """;

    @Test
    @WithMockUser(username = "1")
    @Sql(statements = SEED)
    void listsOnlyMyOrdersNewestFirst() throws Exception {
        mvc.perform(get("/api/orders"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(101))
                .andExpect(jsonPath("$[1].id").value(100));
    }
}
