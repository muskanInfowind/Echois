-- Change notification preference defaults to false (opt-in, not opt-out)
-- New users will default to off. Existing user preferences are preserved.
ALTER TABLE profiles
  ALTER COLUMN notify_sharing_updates SET DEFAULT false,
  ALTER COLUMN notify_on_this_day SET DEFAULT false;
