-- ============================================
-- TCW Admin Studio: Saree product fields & category relationships
-- Forward-only migration. Do not edit existing migrations.
-- ============================================

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS subcategory_id UUID REFERENCES public.subcategories(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS selling_price NUMERIC(12, 2) NOT NULL CHECK (selling_price >= 0),
    ADD COLUMN IF NOT EXISTS compare_at_price NUMERIC(12, 2) CHECK (compare_at_price >= 0),
    ADD COLUMN IF NOT EXISTS attributes JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_subcategory_id ON public.products(subcategory_id);
CREATE INDEX IF NOT EXISTS idx_products_selling_price ON public.products(selling_price);
