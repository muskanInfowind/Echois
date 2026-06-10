-- Revoke default EXECUTE permission from PUBLIC and anon for all SECURITY DEFINER functions

-- 1. create_comment_notification
REVOKE ALL ON FUNCTION public.create_comment_notification FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_comment_notification TO authenticated, service_role;

-- 2. create_invitation_notification
REVOKE ALL ON FUNCTION public.create_invitation_notification FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_invitation_notification TO authenticated, service_role;

-- 3. create_journal_update
REVOKE ALL ON FUNCTION public.create_journal_update FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_journal_update TO authenticated, service_role;

-- 4. create_shared_journal
REVOKE ALL ON FUNCTION public.create_shared_journal FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_shared_journal TO authenticated, service_role;

-- 5. get_member_email
-- Assuming it takes parameters, postgres sometimes needs the exact signature for REVOKE if it's overloaded, 
-- but if there is only one, this syntax usually works or we can use the specific signature.
-- Supabase warning showed public.get_member_email(target_user_id uuid)
REVOKE ALL ON FUNCTION public.get_member_email FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_member_email TO authenticated, service_role;

-- 6. handle_new_user (usually triggered by auth trigger, doesn't need authenticated role execution, service_role is enough, or supabase_admin)
REVOKE ALL ON FUNCTION public.handle_new_user FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user TO service_role;

-- 7. is_journal_owner_or_contributor
REVOKE ALL ON FUNCTION public.is_journal_owner_or_contributor FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_journal_owner_or_contributor TO authenticated, service_role;

-- 8. rls_auto_enable
REVOKE ALL ON FUNCTION public.rls_auto_enable FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rls_auto_enable TO service_role;
