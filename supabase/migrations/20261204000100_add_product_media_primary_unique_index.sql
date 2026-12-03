-- Enforce at most one primary image per product at the database level.
-- The partial unique index guarantees a single is_primary = true row per product_id.
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_media_primary_per_product
ON "product_media" ("product_id") WHERE "is_primary" = true;
