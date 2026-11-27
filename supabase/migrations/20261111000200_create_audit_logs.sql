
-- Create audit_logs table for tracing sensitive administrative operations
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    actor_user_id UUID
        REFERENCES public.user_profiles(id) ON DELETE SET NULL,

    target_user_id UUID
        REFERENCES public.user_profiles(id) ON DELETE SET NULL,

    action TEXT NOT NULL,

    entity_type TEXT NOT NULL,

    entity_id UUID,

    metadata JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_actor_user_id
    ON public.audit_logs(actor_user_id);

CREATE INDEX idx_audit_logs_target_user_id
    ON public.audit_logs(target_user_id);

CREATE INDEX idx_audit_logs_created_at
    ON public.audit_logs(created_at);

-- Enable RLS (no client-facing policies; NestJS enforces authorization)
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
