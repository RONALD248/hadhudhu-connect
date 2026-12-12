ALTER TABLE public.pledges ADD CONSTRAINT pledges_member_profile_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.pledges VALIDATE CONSTRAINT pledges_member_profile_fkey;
ALTER TABLE public.pledges DROP CONSTRAINT pledges_user_id_fkey;
CREATE OR REPLACE FUNCTION public.record_pledge_payment(_pledge_id uuid, _amount numeric, _payment_method text, _reference_number text DEFAULT NULL, _description text DEFAULT NULL)
RETURNS public.pledges
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE p public.pledges; result public.pledges; actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR NOT (public.has_role(actor, 'super_admin') OR public.has_role(actor, 'treasurer')) THEN
    RAISE EXCEPTION 'Only the Treasurer or Super Admin can record pledge payments' USING ERRCODE='42501';
  END IF;
  IF _amount IS NULL OR _amount <= 0 OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount <> round(_amount, 2) THEN
    RAISE EXCEPTION 'Enter a positive amount with at most two decimal places';
  END IF;
  IF _payment_method IS NULL OR _payment_method NOT IN ('cash','mpesa','bank_transfer','cheque') THEN RAISE EXCEPTION 'Select a valid payment method'; END IF;
  SELECT * INTO p FROM public.pledges WHERE id=_pledge_id AND is_deleted=false FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pledge not found or archived'; END IF;
  INSERT INTO public.payments(user_id,category_id,amount,payment_method,payment_date,reference_number,description,recorded_by)
  VALUES(p.user_id,p.category_id,_amount,_payment_method,CURRENT_DATE,NULLIF(btrim(_reference_number),''),COALESCE(NULLIF(btrim(_description),''),'Pledge payment'),actor);
  UPDATE public.pledges SET fulfilled_amount=COALESCE(p.fulfilled_amount,0)+_amount,
    status=CASE WHEN COALESCE(p.fulfilled_amount,0)+_amount>=p.amount THEN 'fulfilled' ELSE 'pending' END
  WHERE id=_pledge_id RETURNING * INTO result;
  RETURN result;
END; $$;
REVOKE EXECUTE ON FUNCTION public.record_pledge_payment(uuid,numeric,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_pledge_payment(uuid,numeric,text,text,text) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';