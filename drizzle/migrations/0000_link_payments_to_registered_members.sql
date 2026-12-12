ALTER TABLE public.payments ADD CONSTRAINT payments_member_profile_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE public.payments VALIDATE CONSTRAINT payments_member_profile_fkey;
ALTER TABLE public.payments DROP CONSTRAINT payments_user_id_fkey;
NOTIFY pgrst, 'reload schema';