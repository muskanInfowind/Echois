-- Returns the email of a user the caller shares at least one journal with.
-- SECURITY DEFINER lets it access auth.users without exposing it broadly.
CREATE OR REPLACE FUNCTION get_member_email(target_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid := auth.uid();
  shared_count integer;
  target_email text;
BEGIN
  IF caller_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Caller must share at least one journal with the target user
  SELECT COUNT(*) INTO shared_count
  FROM journal_members jm
  WHERE jm.user_id = caller_id
    AND jm.journal_id IN (
      SELECT journal_id FROM journal_members WHERE user_id = target_user_id
    );

  IF shared_count = 0 THEN
    RETURN NULL;
  END IF;

  SELECT email INTO target_email FROM auth.users WHERE id = target_user_id;
  RETURN target_email;
END;
$$;
