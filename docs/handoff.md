# Session Handoff

## Last session: May 5, 2026

All work committed. **Push to GitHub still needed.**

### Commits shipped this session (single commit — 30 files)

**Notifications**
- Fix daily/weekly local reminder scheduling (correct Expo SDK 54 trigger format — was silently failing on device)
- Rename "Sharing Updates" → "Shared Journal Updates"; logic now only fires for shared journal entries (not personal/connection feed)
- Push notifications for Reflections (comments) — separate toggle from journal update preference
- On This Day push notifications: new `on-this-day` Edge Function + pg_cron job (runs 9am daily, queries entries from prior years on same month/day)
- Type-aware push preference checks in `send-push` Edge Function (`notification_type` field distinguishes journal_update vs comment)

**Referral program**
- `profiles.referred_by` set on first invite acceptance (first-inviter wins, never overwritten)
- RC `INITIAL_PURCHASE` webhook extends referrer's `promo_ends_at` +30 days
- `promo_ends_at` on subscriptions treated as Plus access independent of billing tier

**Beta tester promos**
- Migration 043: `promo_codes`, `promo_redemptions`, `beta_testers` tables; seeds BETA60 code
- `redeem-promo` Edge Function: whitelist-gated BETA60 (60 days), prevents double redemption, sets `is_beta_tester = true`
- Paywall screen loads `beta_plus` RC offering for beta users (locked-in pricing)
- Promo code input ("Have a promo code?") added to paywall screen

**Members screen — co-author/connection UX**
- "Add Connection" button on each co-author row who isn't already a connection
- "Invite Connection from Co-Authors" suggestions list in the connection invite form (below email input)
- After invite sent: button becomes "PENDING" label; co-author removed from suggestions list
- Separate "Pending Invites" section in Connections tab (no longer buried inside member list)
- Swipe-to-remove: content stays fixed, trash icon slides in from right (custom PanResponder — no nested touchables)
- Row tap vs action button split into separate, non-nested TouchableOpacity areas (fixes accidental connection invite trigger)
- Graceful "Already invited" alert instead of generic error on retry

**Invite flow**
- Fix broken `getUserByEmail` call in `send-invitation` (method doesn't exist in Supabase JS v2)
- `?role=co_author` / `?role=connection` appended to all new invite URLs
- Friendly error messages when a cancelled invite link is opened ("This invite to become a connection is no longer valid.")
- `acceptInvitation` service now parses Edge Function error body for real message instead of generic SDK message

---

## Previous session: May 1, 2026

All work committed. **Push to GitHub still needed.**

### Commits shipped that session

| What | Files |
|---|---|
| Fix TestFlight crash — RevenueCat API key missing in preview env | `app/_layout.tsx`, `eas.json` |
| Fix person-add icon shown on My Journal (should be Shared only) | `app/(app)/feed/index.tsx` |
| Fix subscription tier mismatch — sync RC entitlements on mount | `src/hooks/useSubscription.ts` |
| Fix edit/delete button shown to non-authors in shared journals | `app/(app)/feed/[id].tsx` |
| Add missing fields to subscription fallback object | `src/services/auth.service.ts` |
| Enable Sentry source map uploads on production builds | `eas.json` |
| Rename "Reset Password" → "Email & Password" on profile screen | `app/(app)/profile/index.tsx` |
| Fix archive: show co-author entries; fix journal filter returning 0 results | `src/hooks/useShelf.ts`, `src/services/entries.service.ts` |

Also shipped across prior sessions (all committed):
- Simplified media picker (camera, gallery, mic)
- Notification bell + unread dot on Feed and Social
- Social feed filter persistence
- Co-author comment fix, tab flash improvements
- In-app notifications log

---

## Pending / Blocked

### Manual steps before beta pricing works
1. Create $59.99/year subscription product in App Store Connect (new product ID)
2. Create the same in Google Play Console
3. In RevenueCat dashboard: create Offering called `beta_plus` pointing to those products
4. Add beta tester emails to DB: `INSERT INTO beta_testers (email) VALUES ('tester@example.com');`

### Android setup — blocked on user actions
Code complete. Still needs:
1. Firebase project created, `google-services.json` added to project root
2. SHA-256 fingerprint from Play Console added to Firebase + `cloudflare/.well-known/assetlinks.json`
3. Play Console app entry + internal testing track set up
4. New EAS Android build

See `docs/android-setup.md` for full steps.

### Universal Links — partially deployed
Code complete (AASA file + Cloudflare Worker). Still needs:
1. Cloudflare Worker deployed to echois.app
2. Verify `https://echois.app/.well-known/apple-app-site-association` returns JSON
3. New EAS build (so binary includes the associated domains entitlement)

See `docs/universal-links.md` for full steps.

### Next EAS build
Run `eas build --platform ios --profile production` from the echois folder.

---

## What's new vs. last TestFlight build (full list)

### Notifications
- Daily/weekly reminder notifications now actually fire on device (were silently broken)
- "Shared Journal Updates" push — renamed from "Sharing Updates"; now correctly scoped to shared journals only
- New push notification when someone adds a Reflection (comment) to your entry
- On This Day push: every morning at 9am, if you have memories from this date in past years, you'll get a push
- Notification preferences are now type-aware (disabling Shared Journal Updates doesn't block Reflection pushes)

### Referral program
- Invite someone → they subscribe to Plus → you get 30 days of Plus free automatically
- Stacks: each referral extends your promo end date by another 30 days

### Beta tester promos
- Enter promo code BETA60 at the paywall (approved beta testers only) → 60 days of Plus
- After redeeming BETA60, the paywall shows a locked-in $59.99/year option (requires manual App Store + RC setup first)
- Double-redemption blocked; non-approved users see "This code is not available for your account"

### Members screen
- Co-Authors tab: each co-author who isn't already a connection shows an "Add Connection" button — tap to invite instantly
- Connection invite form now shows "Invite Connection from Co-Authors" list — tap any name to send without typing an email
- After sending a connection invite, the button changes to "PENDING" immediately
- Connections tab has a dedicated "Pending Invites" section so outgoing invites are easy to find
- Swipe left on any member row → trash icon slides in from the right; the name stays visible
- Tapping a name now reliably opens the detail sheet (was sometimes triggering the wrong action)

### Invite flow
- Cancelled invite links now show a friendly message: "This invite to become a connection is no longer valid." (or co-author version)
- Fixed a backend bug that caused "Add Connection" to fail with a technical error when a pending invite already existed

### Other
- Simplified media picker (camera, gallery, mic — 3 buttons instead of 5)
- Notification bell + unread dot on Feed tab
- Archive (The Shelf) now shows co-author entries from shared journals
- Archive journal filter works correctly
- Social feed filter persists across tab switches
- Non-authors can no longer see edit/delete on shared journal entries
- "Email & Password" label on profile screen (was "Reset Password")
- Sentry source maps enabled for real stack traces in crash reports
- RevenueCat crash fix on app launch

### Voice memo transcription
Not yet confirmed working end-to-end on a real device. Test: create entry with voice memo → wait 15s → open detail → transcript should appear below audio player.

### App Store metadata
Screenshots, description, keywords, and privacy labels still needed before App Review submission.
