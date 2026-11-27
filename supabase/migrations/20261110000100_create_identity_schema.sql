
-- 1. Application user profiles
CREATE TABLE public.user_profiles (
    id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,

    display_name TEXT,
    avatar_url TEXT,

    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Application roles
CREATE TABLE public.roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name TEXT NOT NULL UNIQUE
        CHECK (name IN ('CUSTOMER', 'ADMIN', 'SUPPORT')),

    description TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. User-to-role assignments
CREATE TABLE public.user_roles (
    user_id UUID NOT NULL
        REFERENCES public.user_profiles(id) ON DELETE CASCADE,

    role_id UUID NOT NULL
        REFERENCES public.roles(id) ON DELETE RESTRICT,

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (user_id, role_id)
);

CREATE INDEX idx_user_roles_role_id
    ON public.user_roles(role_id);

CREATE INDEX idx_user_profiles_status
    ON public.user_profiles(status);

-- 4. Automatically update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_profiles_updated_at
BEFORE UPDATE ON public.user_profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- 5. Enable RLS on application tables
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- No client-facing policies are created intentionally.
-- The NestJS backend accesses PostgreSQL through its
-- server-side database connection and enforces authorization.
-- Never expose this privileged connection to the frontend.

-- 6. Seed the available roles
INSERT INTO public.roles (name, description)
VALUES
    ('CUSTOMER', 'Standard customer account'),
    ('ADMIN', 'Store administrator'),
    ('SUPPORT', 'Customer support staff')
ON CONFLICT (name) DO NOTHING;
