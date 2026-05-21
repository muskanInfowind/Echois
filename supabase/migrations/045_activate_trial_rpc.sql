-- Create RPC function to allow users to activate their own 14-day free trial.
-- Defined as SECURITY DEFINER to bypass RLS, but strictly gated to the authenticated user (auth.uid()).
CREATE OR REPLACE FUNCTION activate_trial()
RETURNS json AS $$
DECLARE
  updated_sub record;
BEGIN
  UPDATE subscriptions
  SET tier = 'plus',
      status = 'trialing',
      trial_ends_at = now() + interval '14 days',
      current_period_end = now() + interval '14 days',
      updated_at = now()
  WHERE user_id = auth.uid()
  RETURNING * INTO updated_sub;

  IF NOT FOUND THEN
    -- If no subscription row exists, create one
    INSERT INTO subscriptions (user_id, tier, status, trial_ends_at, current_period_end, updated_at)
    VALUES (auth.uid(), 'plus', 'trialing', now() + interval '14 days', now() + interval '14 days', now())
    RETURNING * INTO updated_sub;
  END IF;

  RETURN row_to_json(updated_sub);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
