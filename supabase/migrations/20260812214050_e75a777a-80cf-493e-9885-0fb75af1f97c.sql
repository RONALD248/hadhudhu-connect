CREATE OR REPLACE FUNCTION public.normalize_phone(_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $function$
DECLARE
  digits text;
BEGIN
  digits := regexp_replace(COALESCE(_phone, ''), '\D', '', 'g');

  IF digits = '' THEN
    RETURN NULL;
  END IF;

  IF left(digits, 3) = '254' THEN
    digits := substr(digits, 4);
  END IF;

  digits := regexp_replace(digits, '^0+', '');

  IF length(digits) > 9 THEN
    digits := right(digits, 9);
  END IF;

  RETURN NULLIF(digits, '');
END;
$function$;