-- Add missing INSERT RLS policy on profiles.
--
-- PostgreSQL requires both INSERT and UPDATE permission for upsert (INSERT ... ON CONFLICT DO UPDATE),
-- even when the conflicting row already exists. Without this policy, completeOnboarding() fails
-- with a permission error for all users, showing "Something went wrong" on the last onboarding step.
--
-- The profile row is created by the handle_new_user() trigger (SECURITY DEFINER, bypasses RLS),
-- so this policy is a safety net for client-side upserts like completeOnboarding.

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);
