package com.example.shop.order;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** 通知倉庫系統備貨（design D5）。 */
@Component
public class WarehouseClient {

    private static final Logger log = LoggerFactory.getLogger(WarehouseClient.class);

    private final RestClient client;

    public WarehouseClient(@Value("${warehouse.url}") String baseUrl) {
        this.client = RestClient.create(baseUrl);
    }

    public void notifyCreated(long orderId) {
        try {
            client.post().uri("/shipments").body(Map.of("orderId", orderId)).retrieve().toBodilessEntity();
            log.info("已通知倉庫 orderId={}", orderId);
        } catch (RestClientException e) {
            log.warn("通知倉庫失敗 orderId={}", orderId, e);
        }
    }
}
