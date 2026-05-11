-- 037_add_is_draft.sql
-- Adds is_draft to entries so users can save work-in-progress without publishing.
-- Drafts are invisible to all feeds. No new RLS policy needed — the existing
-- "Authors and co-authors can manage entries" FOR ALL policy already covers
-- the author's own rows regardless of is_draft value.

ALTER TABLE entries
  ADD COLUMN is_draft boolean NOT NULL DEFAULT false;

-- Partial index: keeps draft lookups fast without bloating the main index.
CREATE INDEX idx_entries_drafts_author ON entries (author_id)
  WHERE is_draft = true;

-- Update the entry limit trigger to skip draft inserts.
-- Drafts only count against the free-tier cap when published
-- (i.e. when is_draft is flipped to false via UPDATE).
CREATE OR REPLACE FUNCTION check_entry_limit()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  author_tier    text;
  monthly_count  integer;
  lifetime_count integer;
BEGIN
  -- Drafts bypass the limit; the limit fires on publish (UPDATE → is_draft=false)
  IF NEW.is_draft = true THEN RETURN NEW; END IF;

  SELECT s.tier INTO author_tier
  FROM subscriptions s WHERE s.user_id = NEW.author_id;

  IF author_tier = 'free' THEN
    SELECT COUNT(*) INTO monthly_count
    FROM entries
    WHERE author_id = NEW.author_id
      AND is_draft = false
      AND date_trunc('month', created_at) = date_trunc('month', now());
    IF monthly_count >= 10 THEN
      RAISE EXCEPTION 'Free plan limit reached: maximum 10 entries per month';
    END IF;

    SELECT COUNT(*) INTO lifetime_count
    FROM entries
    WHERE author_id = NEW.author_id AND is_draft = false;
    IF lifetime_count >= 50 THEN
      RAISE EXCEPTION 'Free plan limit reached: maximum 50 entries total';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
