-- Add soft-delete support across tables. Super Admin can archive any record
-- for correction. Rows stay in the DB (auditable) but are hidden from normal
-- views. activity_logs remains immutable.

-- 1. Add is_deleted flag + who/when to relevant tables
ALTER TABLE public.payments               ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
                                          ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
                                          ADD COLUMN IF NOT EXISTS deleted_by UUID,
                                          ADD COLUMN IF NOT EXISTS deleted_reason TEXT;

ALTER TABLE public.pledges                ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
                                          ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
                                          ADD COLUMN IF NOT EXISTS deleted_by UUID,
                                          ADD COLUMN IF NOT EXISTS deleted_reason TEXT;

ALTER TABLE public.attendance_records     ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
                                          ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
                                          ADD COLUMN IF NOT EXISTS deleted_by UUID,
                                          ADD COLUMN IF NOT EXISTS deleted_reason TEXT;

ALTER TABLE public.church_services        ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
                                          ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
                                          ADD COLUMN IF NOT EXISTS deleted_by UUID,
                                          ADD COLUMN IF NOT EXISTS deleted_reason TEXT;

ALTER TABLE public.events                 ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
                                          ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
                                          ADD COLUMN IF NOT EXISTS deleted_by UUID,
                                          ADD COLUMN IF NOT EXISTS deleted_reason TEXT;

ALTER TABLE public.payment_confirmations  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false,
                                          ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
                                          ADD COLUMN IF NOT EXISTS deleted_by UUID,
                                          ADD COLUMN IF NOT EXISTS deleted_reason TEXT;

-- departments, payment_categories, profiles already have is_active for archival.

-- 2. Super Admin can UPDATE (archive) any row on these tables
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['payments','pledges','attendance_records','church_services','events','payment_confirmations','departments','payment_categories','profiles']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Super admin can archive %I" ON public.%I', t, t);
    EXECUTE format($p$CREATE POLICY "Super admin can archive %1$I" ON public.%1$I
      FOR UPDATE TO authenticated
      USING (public.has_role(auth.uid(), 'super_admin'::app_role))
      WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role))$p$, t);
  END LOOP;
END $$;

-- 3. Audit trigger: any soft-delete writes to activity_logs
CREATE OR REPLACE FUNCTION public.log_soft_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND COALESCE(OLD.is_deleted, false) = false AND NEW.is_deleted = true THEN
    NEW.deleted_at := now();
    NEW.deleted_by := auth.uid();
    INSERT INTO public.activity_logs (user_id, action, entity_type, entity_id, details)
    VALUES (auth.uid(), 'record_archived', TG_TABLE_NAME, NEW.id,
            jsonb_build_object('reason', NEW.deleted_reason));
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['payments','pledges','attendance_records','church_services','events','payment_confirmations']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_log_soft_delete ON public.%I', t);
    EXECUTE format('CREATE TRIGGER trg_log_soft_delete BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_soft_delete()', t);
  END LOOP;
END $$;
