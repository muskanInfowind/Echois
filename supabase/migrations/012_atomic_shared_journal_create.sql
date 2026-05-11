-- ============================================================
-- Fix: atomic shared journal creation + clean up orphaned rows
--
-- Previously, createSharedJournal() did two separate inserts.
-- If the journal_members insert failed (e.g. RLS), the journals
-- row was already committed, creating orphaned shared journals
-- that count against the limit trigger.
--
-- This migration:
-- 1. Deletes orphaned shared journals (no journal_members row)
-- 2. Adds an RPC that creates both rows in a single transaction
-- ============================================================


-- ── 1. Clean up orphaned shared journals ─────────────────────
DELETE FROM journals
WHERE type = 'shared'
  AND NOT EXISTS (
    SELECT 1 FROM journal_members jm
    WHERE jm.journal_id = journals.id
  );


-- ── 2. Atomic RPC: create journal + owner member row ─────────
CREATE OR REPLACE FUNCTION create_shared_journal(journal_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_journal_id uuid;
BEGIN
  -- Insert the shared journal
  INSERT INTO journals (owner_id, name, type)
  VALUES (auth.uid(), journal_name, 'shared')
  RETURNING id INTO new_journal_id;

  -- Insert the owner membership row
  INSERT INTO journal_members (journal_id, user_id, role, accepted_at)
  VALUES (new_journal_id, auth.uid(), 'owner', now());

  RETURN new_journal_id;
END;
$$;

-- Allow authenticated users to call the function
GRANT EXECUTE ON FUNCTION create_shared_journal(text) TO authenticated;
