ALTER TABLE users ADD COLUMN IF NOT EXISTS seller_application jsonb;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS business_days jsonb;
