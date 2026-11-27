
-- 1. Add customer profile fields to user_profiles
ALTER TABLE public.user_profiles
    ADD COLUMN IF NOT EXISTS username TEXT,
    ADD COLUMN IF NOT EXISTS customer_code TEXT,
    ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Database-level unique constraints
--    Case-insensitive username uniqueness (functional index)
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_username_lower
    ON public.user_profiles (lower(username))
    WHERE username IS NOT NULL;

--    Customer code uniqueness (partial index on non-null values)
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_customer_code
    ON public.user_profiles (customer_code)
    WHERE customer_code IS NOT NULL;

-- 3. Backfill customer_code for existing profiles (one-time, transactional per row)
DO $$
DECLARE
    rec RECORD;
    code TEXT;
    charset TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    i INT;
BEGIN
    FOR rec IN
        SELECT id FROM public.user_profiles WHERE customer_code IS NULL
    LOOP
        LOOP
            code := 'TCW-';
            FOR i IN 1..6 LOOP
                code := code || substr(charset, (floor(random() * length(charset))::int) + 1, 1);
            END LOOP;

            BEGIN
                UPDATE public.user_profiles
                SET customer_code = code
                WHERE id = rec.id AND customer_code IS NULL;
                IF FOUND THEN
                    EXIT;
                END IF;
            EXCEPTION WHEN unique_violation THEN
                -- Code taken by another row; retry with a new code.
                CONTINUE;
            END;
        END LOOP;
    END LOOP;
END $$;

-- 4. Keep updated_at in sync on future updates (preserves existing trigger behaviour)
--    The user_profiles_updated_at trigger from the initial migration already handles this.
