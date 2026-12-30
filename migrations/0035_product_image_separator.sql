CREATE TABLE IF NOT EXISTS product_image_collections (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  created_by varchar NOT NULL REFERENCES users(id),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_image_separator_jobs (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  source_image_url text NOT NULL,
  source_mime_type varchar(100) NOT NULL,
  source_width integer NOT NULL,
  source_height integer NOT NULL,
  requested_product_count integer,
  detected_product_count integer NOT NULL DEFAULT 0,
  status varchar(32) NOT NULL DEFAULT 'queued',
  stage varchar(48) NOT NULL DEFAULT 'queued',
  error text,
  created_by varchar NOT NULL REFERENCES users(id),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_image_separator_items (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id varchar NOT NULL REFERENCES product_image_separator_jobs(id) ON DELETE CASCADE,
  collection_id varchar REFERENCES product_image_collections(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  detection_label text NOT NULL,
  confidence integer NOT NULL DEFAULT 0,
  needs_review boolean NOT NULL DEFAULT true,
  review_reason text,
  crop_box jsonb NOT NULL,
  detail_crops jsonb NOT NULL DEFAULT '[]'::jsonb,
  main_image_url text NOT NULL,
  main_image_asset_url text NOT NULL,
  detail_image_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  detail_image_asset_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  status varchar(32) NOT NULL DEFAULT 'pending_review',
  approved_at timestamp,
  saved_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_image_separator_items_job_idx
  ON product_image_separator_items (job_id, created_at);
CREATE INDEX IF NOT EXISTS product_image_separator_items_collection_idx
  ON product_image_separator_items (collection_id, created_at);
