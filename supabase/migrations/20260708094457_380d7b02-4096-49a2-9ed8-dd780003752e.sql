
-- Fix confirm_identity_spoof: enforce that the user_id fields match auth.uid()
DROP POLICY IF EXISTS "Treasurers can manage confirmations" ON public.payment_confirmations;
CREATE POLICY "Treasurers can manage confirmations"
ON public.payment_confirmations
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role) OR has_role(auth.uid(), 'treasurer'::app_role))
WITH CHECK (
  (has_role(auth.uid(), 'super_admin'::app_role) OR has_role(auth.uid(), 'treasurer'::app_role))
  AND (treasurer_user_id IS NULL OR treasurer_user_id = auth.uid())
  AND (secretary_user_id IS NULL OR secretary_user_id = auth.uid() OR has_role(auth.uid(), 'super_admin'::app_role))
);

DROP POLICY IF EXISTS "Secretaries can update confirmations" ON public.payment_confirmations;
CREATE POLICY "Secretaries can update confirmations"
ON public.payment_confirmations
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'secretary'::app_role))
WITH CHECK (
  has_role(auth.uid(), 'secretary'::app_role)
  AND (secretary_user_id IS NULL OR secretary_user_id = auth.uid())
);

-- Fix church_services_universal_select: restrict to active members (profile) or staff
DROP POLICY IF EXISTS "Members can view services" ON public.church_services;
CREATE POLICY "Members can view services"
ON public.church_services
FOR SELECT
TO authenticated
USING (
  is_staff(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.profiles pr
    WHERE pr.user_id = auth.uid() AND pr.is_active = true
  )
);

DROP POLICY IF EXISTS "require_auth_services" ON public.church_services;
CREATE POLICY "require_auth_services"
ON public.church_services
FOR ALL
TO authenticated
USING (
  is_staff(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.profiles pr
    WHERE pr.user_id = auth.uid() AND pr.is_active = true
  )
)
WITH CHECK (is_staff(auth.uid()));
