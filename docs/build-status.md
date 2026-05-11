# Build & Submission Status

## iOS

**Last build:** #16 — submitted to App Store Connect via `eas submit --platform ios --latest`

**What's in the last build:**
- RevenueCat IAP (replaces Stripe, App Store compliant)
- Free + Plus two-tier model
- 14-day free trial, monthly/annual billing ($7.99/mo or $74.99/yr)
- 5 photos per entry for Plus
- Loops transactional emails: co-author invite, connection invite, trial reminder
- DB enforcement: media limits, journal caps
- Video record/pick/compress/thumbnail/playback (Plus only)
- Sentry crash reporting + source maps
- Google OAuth sign-in
- AI-generated prompts (Plus only)
- Location tagging on entries
- Voice memo recording + transcription via Edge Function
- Universal links (AASA deployed to Cloudflare)

**What's new since last build (ready to ship):**
- Simplified media picker (camera, gallery, mic — 3 buttons instead of 5)
- In-app notifications bell with unread dot on Feed and Social
- Comments & Reflections toggle in notification settings
- Social feed filter persistence fixes
- Co-author comment fix (migration 034)
- Tab flash improvements

**Still needs testing on device:**
- Voice memo transcription: create entry with voice memo → wait 15s → open detail → transcript should appear below audio player

**App Store metadata still needed:**
- Screenshots
- App description + keywords
- Privacy nutrition labels

## Android

Not yet built. See `docs/android-setup.md` — blocked on Firebase + Play Console setup from user.

## EAS Build Quota

~13-14 of 30 free builds remaining as of April 30, 2026. Quota resets May 1, 2026.

## Build Commands

```bash
# TestFlight / internal preview
eas build --platform ios --profile preview

# Production (App Store submission)
eas build --platform ios --profile production
eas submit --platform ios --latest

# Android (once setup is complete)
eas build --platform android --profile production
eas submit --platform android --profile production
```
