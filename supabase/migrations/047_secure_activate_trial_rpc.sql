-- Revoke default EXECUTE permission from PUBLIC and anon to prevent unauthenticated access
REVOKE ALL ON FUNCTION public.activate_trial() FROM PUBLIC, anon;

-- Grant EXECUTE permission only to authenticated users
GRANT EXECUTE ON FUNCTION public.activate_trial() TO authenticated;
-- Grant EXECUTE permission to service_role just in case it is needed by edge functions or backend scripts
GRANT EXECUTE ON FUNCTION public.activate_trial() TO service_role;
