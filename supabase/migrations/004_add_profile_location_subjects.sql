-- ============================================================
-- Add location and subjects to profiles
-- location: free-text city/place the user identifies with
-- subjects: up to 4 topics describing what they journal
-- ============================================================

ALTER TABLE profiles
  ADD COLUMN location text,
  ADD COLUMN subjects text[];
