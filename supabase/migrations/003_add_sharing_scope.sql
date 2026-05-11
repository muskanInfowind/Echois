-- ============================================================
-- Add sharing_scope to entries
-- Replaces the boolean is_shared with a 3-level enum:
--   private  → Mine only (was is_shared = false)
--   family   → Visible to Family plan journal members
--   extended → Visible to any invited connection (social feed, all tiers)
-- ============================================================

CREATE TYPE sharing_scope AS ENUM ('private', 'family', 'extended');

ALTER TABLE entries
  ADD COLUMN sharing_scope sharing_scope NOT NULL DEFAULT 'private';

-- Migrate existing data: is_shared = true → extended, false → private
UPDATE entries
  SET sharing_scope = CASE WHEN is_shared THEN 'extended' ELSE 'private' END;

-- NOTE: is_shared is kept for now for backward compat.
-- Drop in a future migration once all queries use sharing_scope:
-- ALTER TABLE entries DROP COLUMN is_shared;

-- ── RLS: update policies to use sharing_scope ────────────────────────────────
-- (Existing policies that check is_shared will need updating separately
--  once the column is confirmed to work correctly in production)
