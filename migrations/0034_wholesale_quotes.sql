ALTER TABLE products
  ADD COLUMN IF NOT EXISTS wholesale_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS wholesale_min_quantity integer NOT NULL DEFAULT 10;

CREATE TABLE IF NOT EXISTS wholesale_quote_requests (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text NOT NULL UNIQUE,
  product_id varchar NOT NULL REFERENCES products(id),
  variant_id varchar REFERENCES product_variants(id),
  selected_color varchar,
  selected_size varchar,
  store_id varchar REFERENCES stores(id),
  seller_id varchar NOT NULL REFERENCES users(id),
  buyer_id varchar NOT NULL REFERENCES users(id),
  quantity integer NOT NULL,
  buyer_note text,
  status text NOT NULL DEFAULT 'sent',
  quote_price numeric(10,2),
  quote_delivery_fee numeric(10,2) DEFAULT 0,
  quote_note text,
  quoted_at timestamp,
  quote_expires_at timestamp,
  decline_reason text,
  order_id varchar,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wholesale_quote_requests_buyer_idx
  ON wholesale_quote_requests (buyer_id);
CREATE INDEX IF NOT EXISTS wholesale_quote_requests_seller_idx
  ON wholesale_quote_requests (seller_id);
CREATE INDEX IF NOT EXISTS wholesale_quote_requests_product_idx
  ON wholesale_quote_requests (product_id);
