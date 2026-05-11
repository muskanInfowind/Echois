-- Referral tracking and promotional Plus access

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS referred_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_beta_tester boolean NOT NULL DEFAULT false;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS promo_ends_at timestamptz;

-- Promo codes (BETA60, influencer codes, etc.)
CREATE TABLE promo_codes (
  code           text PRIMARY KEY,
  days_granted   int NOT NULL,
  max_uses       int,            -- null = unlimited
  uses_count     int NOT NULL DEFAULT 0,
  is_active      boolean NOT NULL DEFAULT true,
  is_whitelisted boolean NOT NULL DEFAULT false, -- if true, only beta_testers table can redeem
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Prevents any user from redeeming the same code twice
CREATE TABLE promo_redemptions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  code        text NOT NULL REFERENCES promo_codes(code),
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, code)
);

-- Approved beta tester emails — only these can redeem whitelisted codes
CREATE TABLE beta_testers (
  email      text PRIMARY KEY,
  added_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta_testers ENABLE ROW LEVEL SECURITY;
-- beta_testers has no user-facing SELECT policy — service role only

CREATE POLICY "Auth users can read active promo codes" ON promo_codes
  FOR SELECT USING (auth.role() = 'authenticated' AND is_active = true);

CREATE POLICY "Users can view own redemptions" ON promo_redemptions
  FOR SELECT USING (user_id = auth.uid());

-- Seed beta tester code (60 days, unlimited uses, whitelist-gated)
INSERT INTO promo_codes (code, days_granted, max_uses, is_whitelisted)
VALUES ('BETA60', 60, null, true);
