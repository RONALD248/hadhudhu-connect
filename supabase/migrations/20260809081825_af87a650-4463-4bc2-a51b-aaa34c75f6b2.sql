-- 1. Optional email on profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;

-- 2. Normalisation helper
CREATE OR REPLACE FUNCTION public.normalize_phone(_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT NULLIF(
    regexp_replace(
      regexp_replace(COALESCE(_phone, ''), '\D', '', 'g'),
      '^(?:0+|254)', '', ''
    ),
    ''
  );
$$;

-- 3. Hard uniqueness where data allows it
CREATE UNIQUE INDEX IF NOT EXISTS profiles_membership_number_unique_idx
  ON public.profiles (lower(btrim(membership_number)))
  WHERE membership_number IS NOT NULL AND btrim(membership_number) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_unique_idx
  ON public.profiles (lower(btrim(email)))
  WHERE email IS NOT NULL AND btrim(email) <> '';

CREATE INDEX IF NOT EXISTS profiles_phone_normalized_idx
  ON public.profiles (public.normalize_phone(phone))
  WHERE phone IS NOT NULL AND btrim(phone) <> '';

-- 4. Server-side duplicate detection across all identifiers
CREATE OR REPLACE FUNCTION public.prevent_duplicate_profiles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  existing RECORD;
  new_phone text;
BEGIN
  -- Normalise inputs
  NEW.email := NULLIF(lower(btrim(NEW.email)), '');
  NEW.membership_number := NULLIF(btrim(NEW.membership_number), '');
  NEW.phone := NULLIF(btrim(NEW.phone), '');
  new_phone := public.normalize_phone(NEW.phone);

  IF NEW.membership_number IS NOT NULL THEN
    SELECT p.first_name, p.last_name INTO existing
    FROM public.profiles p
    WHERE p.id <> NEW.id
      AND lower(btrim(p.membership_number)) = lower(NEW.membership_number)
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'Membership number % already belongs to % %', NEW.membership_number, existing.first_name, existing.last_name
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  IF NEW.email IS NOT NULL THEN
    SELECT p.first_name, p.last_name INTO existing
    FROM public.profiles p
    WHERE p.id <> NEW.id
      AND lower(btrim(p.email)) = NEW.email
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'Email % is already registered to % %', NEW.email, existing.first_name, existing.last_name
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  IF new_phone IS NOT NULL AND length(new_phone) >= 7 THEN
    SELECT p.first_name, p.last_name INTO existing
    FROM public.profiles p
    WHERE p.id <> NEW.id
      AND public.normalize_phone(p.phone) = new_phone
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'Phone number % is already registered to % %', NEW.phone, existing.first_name, existing.last_name
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_profiles ON public.profiles;
CREATE TRIGGER trg_prevent_duplicate_profiles
BEFORE INSERT OR UPDATE OF first_name, last_name, phone, email, membership_number
ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_duplicate_profiles();