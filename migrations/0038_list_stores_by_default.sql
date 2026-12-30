ALTER TABLE stores
  ALTER COLUMN is_listed SET DEFAULT true;

UPDATE stores
SET is_listed = true
WHERE is_listed = false
  AND deleted_at IS NULL
  AND is_active = true
  AND is_approved = true;
