package com.example.shop.order;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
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

    private static String body(String orderNo, int qty) {
        return """
            {"orderNo":"%s","productId":10,"quantity":%d,
             "recipientName":"王小明","recipientPhone":"0912345678","recipientAddress":"台北市信義路一段1號"}
            """.formatted(orderNo, qty);
    }

    @Test
    @WithMockUser(username = "1")
    @Sql(statements = "INSERT INTO product (id, name, stock) VALUES (10, 'pen', 5)")
    void createsOrderWhenStockIsEnough() throws Exception {
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(body("A-1", 2)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber());
    }

    @Test
    @WithMockUser(username = "1")
    @Sql(statements = "INSERT INTO product (id, name, stock) VALUES (10, 'pen', 1)")
    void rejectsWhenOutOfStock() throws Exception {
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(body("A-2", 2)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("OUT_OF_STOCK"));
    }
}
