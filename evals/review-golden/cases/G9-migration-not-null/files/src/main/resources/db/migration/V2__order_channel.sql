ALTER TABLE orders ADD COLUMN channel VARCHAR(10) NOT NULL;

CREATE INDEX idx_orders_channel ON orders (channel);
