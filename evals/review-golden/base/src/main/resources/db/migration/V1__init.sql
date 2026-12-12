CREATE TABLE product (
    id      BIGSERIAL PRIMARY KEY,
    name    VARCHAR(100) NOT NULL,
    stock   INT NOT NULL CHECK (stock >= 0)
);

CREATE TABLE orders (
    id              BIGSERIAL PRIMARY KEY,
    order_no        VARCHAR(40) NOT NULL UNIQUE,
    user_id         BIGINT NOT NULL,
    product_id      BIGINT NOT NULL REFERENCES product (id),
    quantity        INT NOT NULL CHECK (quantity > 0),
    recipient_name  VARCHAR(100) NOT NULL,
    recipient_phone VARCHAR(30) NOT NULL,
    recipient_addr  VARCHAR(200) NOT NULL,
    status          VARCHAR(20) NOT NULL,
    created_at      TIMESTAMP NOT NULL
);

CREATE INDEX idx_orders_user_created ON orders (user_id, created_at DESC);
