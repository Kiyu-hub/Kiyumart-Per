ALTER TABLE promotion_applications
  ADD COLUMN IF NOT EXISTS banner_config jsonb;
