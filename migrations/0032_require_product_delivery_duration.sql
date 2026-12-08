UPDATE products
SET
  is_active = false,
  dynamic_fields = COALESCE(dynamic_fields, '{}'::jsonb) || '{"deliveryDurationPending": true}'::jsonb
WHERE is_active IS TRUE
  AND NULLIF(BTRIM(delivery_duration), '') IS NULL;
