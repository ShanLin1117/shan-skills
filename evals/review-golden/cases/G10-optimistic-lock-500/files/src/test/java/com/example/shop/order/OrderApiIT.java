package com.example.shop.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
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

    @Autowired
    JdbcTemplate jdbc;

    private static final String SEED = """
        INSERT INTO product (id, name, stock) VALUES (10, 'pen', 3);
        INSERT INTO orders (id, order_no, user_id, product_id, quantity, recipient_name, recipient_phone,
                            recipient_addr, status, created_at)
        VALUES (100, 'A-1', 1, 10, 2, 'n', 'p', 'a', 'CREATED', now());
        """;

    private int stock() {
        return jdbc.queryForObject("SELECT stock FROM product WHERE id = 10", Integer.class);
    }

    @Test
    @WithMockUser(username = "1")
    @Sql(statements = SEED)
    void cancelsAndRestocks() throws Exception {
        mvc.perform(post("/api/orders/100/cancel")).andExpect(status().isNoContent());
        assertThat(stock()).isEqualTo(5);
    }

    @Test
    @WithMockUser(username = "1")
    @Sql(statements = SEED)
    void secondCancelIsRejected() throws Exception {
        mvc.perform(post("/api/orders/100/cancel")).andExpect(status().isNoContent());
        mvc.perform(post("/api/orders/100/cancel"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ORDER_NOT_CANCELLABLE"));
        assertThat(stock()).isEqualTo(5);
    }

    @Test
    @WithMockUser(username = "2")
    @Sql(statements = SEED)
    void cannotCancelOthersOrder() throws Exception {
        mvc.perform(post("/api/orders/100/cancel"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ORDER_NOT_FOUND"));
    }
}
