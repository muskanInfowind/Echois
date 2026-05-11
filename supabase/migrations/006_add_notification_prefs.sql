-- Add notification preference columns referenced in the notifications settings screen
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS notify_sharing_updates boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_on_this_day boolean DEFAULT true;
