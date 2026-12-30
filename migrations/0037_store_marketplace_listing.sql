ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS is_listed boolean;

UPDATE stores AS s
SET is_listed = EXISTS (
  SELECT 1
  FROM products AS p
  WHERE p.store_id = s.id
    AND p.is_active = true
)
WHERE is_listed IS NULL;

ALTER TABLE stores
  ALTER COLUMN is_listed SET DEFAULT false,
  ALTER COLUMN is_listed SET NOT NULL;
