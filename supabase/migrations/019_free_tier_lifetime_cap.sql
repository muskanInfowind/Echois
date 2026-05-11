-- Add 50-entry lifetime cap to free tier.
-- Uses CREATE OR REPLACE to update the existing trigger function in-place —
-- the trigger itself (enforce_entry_limit) does not need to be recreated.
CREATE OR REPLACE FUNCTION check_entry_limit()
RETURNS TRIGGER AS $$
DECLARE
  author_tier     text;
  monthly_count   integer;
  lifetime_count  integer;
BEGIN
  SELECT s.tier INTO author_tier
  FROM subscriptions s
  WHERE s.user_id = NEW.author_id;

  IF author_tier = 'free' THEN
    -- Monthly cap: max 10 entries per calendar month
    SELECT COUNT(*) INTO monthly_count
    FROM entries
    WHERE author_id = NEW.author_id
      AND date_trunc('month', created_at) = date_trunc('month', now());

    IF monthly_count >= 10 THEN
      RAISE EXCEPTION 'Free plan limit reached: maximum 10 entries per month';
    END IF;

    -- Lifetime cap: max 50 entries total
    SELECT COUNT(*) INTO lifetime_count
    FROM entries
    WHERE author_id = NEW.author_id;

    IF lifetime_count >= 50 THEN
      RAISE EXCEPTION 'Free plan limit reached: maximum 50 entries total';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
