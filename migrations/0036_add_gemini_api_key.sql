ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS gemini_api_key text;
