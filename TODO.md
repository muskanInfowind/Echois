# Echois To-Do List
_Updated: 2026-04-10_

---

## Before Next TestFlight Build

### Schema & Types (run locally first)
- [ ] `supabase db push` — applies migrations 015 (cascade deletes) and 016 (ai_description, photo_analysis_enabled)
- [ ] `supabase gen types typescript --local > src/types/database.ts` — regenerate after schema change
  - After regen: remove the `as any` casts on `photo_analysis_enabled` in `settings/index.tsx` and `create.tsx`

### Edge Functions (deploy after schema push)
- [ ] `supabase functions deploy tag-photo`
- [ ] `supabase functions deploy transcribe` (if not already deployed to prod)
- [ ] `supabase functions deploy generate-prompts`
- [ ] Confirm `ANTHROPIC_API_KEY` is set as secret: `supabase secrets set ANTHROPIC_API_KEY=sk-...`
- [ ] Confirm `OPENAI_API_KEY` is set as secret (used by transcribe): `supabase secrets set OPENAI_API_KEY=sk-...`

---

## Free Account Testing (8 Test Cases)

Run these on a **fresh free-tier account** before every TestFlight submission:

1. **Entry limit** — Create 10 entries. Attempt to create an 11th. Verify the DB trigger blocks it with a clear error message shown in the app.
2. **Photo limit** — On a free account, attempt to attach 2 photos to one entry. Verify the second is blocked (max 1 photo/entry for free tier). Also verify the paywall or tooltip is shown.
3. **Voice gate** — Tap the mic icon in create screen. Verify the feature is gated with an upgrade prompt (not just silently hidden).
4. **Tags gate** — Attempt to add a tag. Verify the tag input is gated or disabled.
5. **Shelf gate** — Navigate to the Shelf tab. Verify the upgrade gate UI is shown instead of content.
6. **Our Journal gate** — Attempt to invite a member / access the social feed. Verify it's gated or invite button is disabled.
7. **Paywall flow** — Tap any "Upgrade to Plus" button. Verify the subscription screen opens, Stripe products load, and the purchase flow initiates (does not need to complete in test mode).
8. **Sign-out / re-login** — Sign out, log back in. Verify: session restores, feed loads, no crash on re-entry, free tier limits still apply.

---

## Onboarding Questions Review (review together)
- [ ] Review `app/(auth)/onboarding/` screens with user
- [ ] Decide which questions to keep, update, or remove
- [ ] Confirm copy/tone matches the editorial brand voice

---

## Stripe Setup (needs user)
- [ ] Create Stripe products in dashboard:
  - Echois Plus Monthly (~$4.99/mo)
  - Echois Plus Annual (~$39.99/yr)
  - Echois Family Monthly (~$9.99/mo)
  - Echois Family Annual (~$79.99/yr)
- [ ] Copy price IDs into environment or Edge Function config
- [ ] Set up Stripe webhook → Supabase Edge Function `stripe-webhook`
- [ ] Set webhook secret: `supabase secrets set STRIPE_SECRET_KEY=sk_live_... STRIPE_WEBHOOK_SECRET=whsec_...`
- [ ] Test a purchase end-to-end in Stripe test mode

---

## Universal Links (needs Apple Team ID)
- [ ] Get Apple Team ID from Apple Developer portal
- [ ] Deploy `apple-app-site-association` file to Cloudflare
- [ ] Trigger a new EAS build after adding `associatedDomains` to app.json
- Full instructions in `project_universal_links.md`

---

## Android (needs Firebase setup)
- [ ] Create Firebase project and download `google-services.json`
- [ ] Get SHA-256 fingerprint from EAS build
- [ ] Create Play Console developer account + app record
- Full instructions in `project_android_setup.md`

---

## App Store Submission Checklist
- [ ] App icon (1024×1024 PNG, no alpha) — finalize design
- [ ] Splash screen (all sizes)
- [ ] App Store Connect record created
- [ ] Screenshots for all required device sizes (6.7", 6.5", 5.5", iPad Pro)
- [ ] Privacy policy URL (required for App Store — lawyer review pending)
- [ ] App description, keywords, categories
- [ ] Age rating questionnaire
- [ ] Review `app.json` version + build number before each submission

---

## Privacy Policy — Notes for Lawyer Review

### What the app sends to third-party AI services:
1. **Voice audio** → OpenAI Whisper API (transcription only, not stored by OpenAI per their API terms)
2. **Photos** → Anthropic Claude API (only if user opts in via Photo Analysis toggle in settings; generates a text description stored in-app, not retained by Anthropic per their API terms)
3. **Journal text + recent entry excerpts** → Anthropic Claude API (only for generating personalized prompts in Prompt Picker; Plus tier only)

### What NEVER leaves the device:
- Private entries (sharing_scope = 'private')
- Entry content for free-tier users

### Privacy policy options to discuss with lawyer:
**Option A — Minimal disclosure**
- State that audio may be processed by a third-party transcription service
- State that AI features (Plus only) may send content to AI providers
- No mention of specific companies
- Pros: Flexible if providers change. Cons: Less transparent to users.

**Option B — Named disclosure (recommended)**
- Explicitly name OpenAI (Whisper) for transcription and Anthropic (Claude) for AI features
- Link to each provider's privacy policy / API terms
- Pros: Most transparent, builds trust. Cons: Must update if providers change.

**Option C — On-device only claim**
- Claim all processing is on-device (not currently true for voice/prompts/photos)
- Would require switching to Apple Vision + on-device whisper (possible future V2)
- Not viable without significant engineering work

### Key points lawyer should address:
- GDPR / CCPA compliance for EU and California users
- Children's privacy (COPPA) — is a family journal app accessible to children?
- Data retention policy — how long are entries, media, and AI descriptions stored?
- Right to deletion — delete account flow removes all data (migration 015 handles DB cascade)
- Cookie / tracking policy — app uses no analytics currently (Sentry for crash reporting only)

---

## Nice-to-Have (Not Blocking Launch)
- [ ] Push notification copy review — currently generic, should be brand-voice
- [ ] Custom Supabase email templates (confirmation, invite, password reset)
- [ ] On-device photo analysis V2 — Apple Vision (iOS) + ML Kit (Android) to avoid sending photos to cloud
- [ ] Text/audio entry analysis for prompts — opt-in, clearly disclosed — design needed
- [ ] Entry search from feed screen (not just Shelf)
- [ ] Sentry source maps upload in EAS build pipeline
