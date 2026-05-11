-- Replace BETA60 with BETA365 (1 year free for beta testers)
-- and add FOUNDING code for pre-launch subscribers (30 days free + $59.99 pricing)

DELETE FROM promo_codes WHERE code = 'BETA60';

INSERT INTO promo_codes (code, days_granted, max_uses, is_whitelisted)
VALUES
  ('BETA365', 365, null, true),   -- Active beta testers: 1 year free Plus + $59.99/yr pricing
  ('FOUNDING', 30, null, true)    -- Pre-launch subscribers: 30 days free Plus + $59.99/yr pricing
ON CONFLICT (code) DO NOTHING;
