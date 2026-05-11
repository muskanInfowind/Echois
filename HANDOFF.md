# Echois — Handoff Notes

**Date:** April 28, 2026
**Branch:** `main` (paolabeth-oss/Echois)
**Status:** 7 commits ahead of origin/main (committed, not pushed) + 25 uncommitted file changes. Two DB migrations already applied to production. One Edge Function already deployed to production.

---

## Project Overview

Private family memory journal. React Native (Expo) + Supabase + RevenueCat IAP.
Full spec: `PRODUCT_SPEC.md` | Architecture: `ARCHITECTURE.md` | Patterns: `CLAUDE.md`

**Stack:**
- Expo Router (file-based routing)
- Supabase (Postgres + RLS + Edge Functions + Storage)
- RevenueCat (in-app subscriptions)
- EAS Build (remote iOS builds)
- Sentry (crash reporting)
- Loops (transactional email)

---

## Build & Submission Status

- **Build #18** — last submitted build (in TestFlight)
- **Build #19 needed** — there are 7 committed-but-unpushed commits AND 25 uncommitted file changes, all post-Build #18
- **EAS build count** — ~18–19 of 30 free builds used
- **Android** — still pending user actions (see Android section)

### To commit everything, push, and trigger a new build:
```bash
cd /Users/bethleggmac24/Desktop/echois
git add -A
git commit -m "Fix remaining bugs: onboarding, shelf, transcripts, subscriptions, connections, email confirm"
git push origin main
eas build --platform ios --profile production
eas submit --platform ios --latest
```

---

## Everything Changed Since Build #18

There are two groups of changes — both need to be in Build #19.

---

## Group A — Committed But Not Yet Pushed (7 commits)

These are already in `git log` but have never been pushed to GitHub or built.

---

### A1. Logout — Stuck on "Signing out…"
**Commit:** `f0339b4` | **File:** `app/(app)/profile/index.tsx`

`signOut()` had no timeout — a network hang would leave the user stuck on "Signing out…" forever. Added a 10-second timeout with a `finally` block so the loading state always resets.

Also fixed in the same commit: the create screen's "Saving…" could get stuck from a previous entry. `doDiscard` now resets `isLoading`, and save has a 30-second timeout that unblocks the button and alerts the user.

---

### A2. Co-Author — Free User Can't View Shared Journal Tab
**Commit:** `e09014c` | **File:** `src/components/FeedToggle.tsx`

The "Our Journal" tab was blocked for ALL non-Plus users. But free users who have been invited to a shared journal by a Plus user should be able to access it. Fixed: the toggle now only blocks free users who have NO shared journal memberships — if they have one (via invite), the tab is shown.

---

### A3. Three Bugs: Purchase Stays on Free / Invite Error Message / Profile Nav Stuck
**Commit:** `b6db082` | **Files:** `src/hooks/useSubscription.ts`, `supabase/functions/accept-invitation/index.ts`, `app/(app)/_layout.tsx`

- **Purchase stays on free**: After buying Plus via RevenueCat, the app stayed on Free. Root cause: the DB refetch after purchase was taking 30s+ (RevenueCat webhook delay) and overwriting the optimistic update. Fixed: trust RevenueCat's `customerInfo` immediately on purchase; skip the DB refetch.
- **Invite error message**: When accepting a connection invite failed due to a tier limit, the user saw a generic "Failed to accept invitation" instead of the actual reason. Fixed by forwarding the DB error message from the Edge Function.
- **Profile nav stuck**: After navigating deep into settings (subscription, members), pressing the Profile tab didn't reset the stack — the user stayed on the nested screen. Fixed by resetting the profile stack on tab press.

---

### A4. App Startup — Hung on Splash Screen
**Commit:** `451a325` | **Files:** `src/hooks/useAuth.ts`, `app.json`

`loadUserData` had no timeout — a Supabase cold-start hang could freeze the splash screen indefinitely. Added an 8-second `Promise.race` timeout. Also added a `catch` on `getSession()` so `setLoading(false)` always fires even if the call itself throws.

Splash screen logo also updated to `echois_logo_primary_transparent.png`.

---

### A5. Daily/Weekly Journaling Reminders
**Commit:** `dc14350` | **Files:** `src/services/notificationScheduler.ts`, `app/(app)/profile/settings/notifications.tsx`, `src/hooks/useAuth.ts`

New `notificationScheduler` service schedules a repeating local notification at 8pm daily or 10am Sundays based on the user's `reminder_freq` preference. Uses a fixed identifier so it can be cancelled and replaced cleanly. Restores on every app launch to survive reinstalls or OS clearing. Notification copy updated in follow-up commit `aa210f4`.

---

### A6. Minor: Notification Copy + British Spelling
**Commits:** `aa210f4`, `6a8f5f1`

- Notification reminder copy tweaked for tone
- `"organisation"` → `"organization"` in subscription screen

---

## Group B — Uncommitted File Changes (25 files)

Two DB migrations (030, 031) and the `accept-invitation` Edge Function are already live in production. The code changes below are not yet committed.

---

### B1. Subscription Page — Plus Card Not Selectable
**File:** `app/(app)/profile/settings/subscription.tsx`

- Entire Plus card is now a `TouchableOpacity` (was a plain `View` — tapping the card did nothing)
- Button label changed from `"Start free trial"` to `"Upgrade to Plus"`
- Trial badge updated to `"14-day free trial included"` (informational, not prescriptive)
- Legal text: `"Free trial available for first-time subscribers…"` (was "converts to a paid subscription unless cancelled…")
- `disabled` prop now includes `!selectedPkg` so card dims when offerings haven't loaded
- Card dims to `opacity: 0.7` when disabled (was invisible — no visual feedback)
- Cancellation detection improved: checks `msg.includes('cancel')` + `err?.userInfo?.readable_error_code` (was only matching `'cancelled'` and `'userCancelled'` substrings)

---

### B2. Voice Memo Transcript — Scrollable
**File:** `src/components/VoiceMemoPlayer.tsx`

- Transcript `Text` wrapped in `ScrollView` with `maxHeight: 120`
- Long transcripts now scroll within the dark player card instead of expanding it infinitely

---

### B3. Voice Memo Transcript — Editable
**Files:** `src/components/VoiceMemoPlayer.tsx`, `src/components/MediaViewer.tsx`, `app/(app)/feed/[id].tsx`, `app/(app)/shelf/[id].tsx`, `src/services/transcription.service.ts`

- `VoiceMemoPlayer` accepts new `canEdit?: boolean` prop
- When `canEdit` is true, a pencil icon appears next to the transcript
- Tapping it switches to an editable `TextInput` (also scrollable, `maxHeight: 120`) with a "Done" button
- Saving writes directly to `entry_media.transcript` via new `transcriptionService.updateTranscript(mediaId, text)`
- `MediaViewer` accepts and forwards `canEdit` to `VoiceMemoPlayer`
- Both `feed/[id].tsx` and `shelf/[id].tsx` pass `canEdit={canEdit}` to `MediaViewer` (only owners/co-authors can edit)

---

### B4. Connections Sharing — One-Way Visibility Bug (Both Directions Now Work)
**Files:** `supabase/functions/accept-invitation/index.ts`, `supabase/migrations/030_backfill_bidirectional_connections.sql`

**Bug:** When User A invited User B as a connection, sharing was one-directional — User B could see User A's shared entries, but User A could NOT see User B's shared entries. The RLS policy "Connections can view shared entries" requires a `journal_members` row on the other user's personal journal, which was only ever created for the accepter (B), never for the inviter (A).

**Fix:**
- `accept-invitation` Edge Function now, when `role === 'connection'`, also adds the inviter (A) into the accepter's (B) personal journal as a `connection`
- Filters `journals` by `type = 'personal'` to avoid hitting shared journals (free-tier membership limit trigger would block it otherwise)
- Migration 030 backfills the missing inverse rows for all existing accepted connections — **existing users are already fixed, no re-invite needed**
- **Both already deployed to production**

---

### B5. User Deletion — "Database error deleting user"
**File:** `supabase/migrations/031_fix_remaining_cascade_deletes.sql`

**Bug:** Deleting a user from the Supabase dashboard failed because `comments.author_id` and `invitations.invited_by` both referenced `profiles(id)` with no `ON DELETE` action.

**Fix:** Migration 031 adds `ON DELETE CASCADE` to both constraints. Migration 015 had previously fixed `entries.author_id` and `journal_members.invited_by` but missed these two.

**Already applied to production.** User deletion now works.

---

### B6. Email Confirmation Flow — Routes to Login Instead of Onboarding
**Files:** `app/_layout.tsx`, `app/auth/callback.tsx`, `app/(auth)/signup.tsx`

**Bug:** Clicking the Supabase confirmation email link opened the app correctly (Universal Links working), but landed the user on the login/landing screen instead of onboarding.

**Root cause:** `isLoading` starts as `true` in the auth store. On app cold-start via the confirmation link, `useAuthListener`'s `getSession()` ran before `auth/callback.tsx` could exchange the code — it returned `null`, set `isLoading: false`, and the layout immediately redirected to `/(auth)/landing`. The `auth` segment doesn't match `(auth)`, so the existing guard didn't protect it.

**Fix:**
- `_layout.tsx`: Added `inCallbackFlow = segments[0] === 'auth'` guard. Layout no longer redirects when user is on `auth/callback`
- `auth/callback.tsx`: After successful code exchange, fetches the profile and routes to `/(auth)/onboarding/questions` for new users, or `/(app)/feed` for returning users (no more unconditional `/(app)/feed` redirect that caused a flash)
- `signup.tsx`: Alert message changed from `"Tap it to activate your account, then come back and sign in"` → `"Tap it and you'll be taken straight into Echois."`

---

### B7. Voice/Video Upgrade CTA Copy
**File:** `app/(app)/create.tsx`

- Mic icon (non-Plus users): Title changed from `"Voice Memories"` → `"Plus Feature"`, body changed from `"Record and transcribe voice notes with Echois Plus."` → `"Upgrade to Plus to add voice memos to your journal."`
- Video record + video library icons: Title capitalised from `"Plus feature"` → `"Plus Feature"` (body unchanged: `"Upgrade to Plus to add videos to your journal."`)

---

### B8. Shelf — Multiple Bugs Fixed
**Files:** `app/(app)/shelf/index.tsx`, `src/services/entries.service.ts`, `src/hooks/useShelf.ts`

- **Search bar placeholder clipping**: Replaced `padding: 0` with `paddingVertical: 2` + `lineHeight: 20` on `searchInput` style — text was vertically clipped
- **False "No memories this quarter"**: After clearing filters or toggling search, the quarter-empty state showed incorrectly. Fixed by computing `displayEntries` based on `showSearch && searchQuery.trim()` to separate search results from quarter results
- **"Type to search" + "No memories" overlap**: Removed the "Type to search your memories." block entirely; added `!showSearch` guard on the quarter-empty state
- **Filter-empty state**: When filtering by a journal with no results, replaced the full empty-shelf view (with the book icon) with a simple text message + "Show all memories" reset link
- **Journal filter stuck on shared journals**: `fetchAllForShelf` now accepts `journalIds: string[]` (was a single `journalId`). `useShelf` passes `[journal.id, ...memberJournals.map(j => j.id)]`. Filter now checks `entry.journal_id === journalFilter` directly

---

### B9. Invite Acceptance — Stuck Loading + Copy
**File:** `app/invite/[token].tsx`

- Added 15-second `Promise.race` timeout to `acceptInvite()` to prevent infinite spinner
- Connection success body copy: `"You will be able to see entries they choose to share with you, and they can see your shared entries too."`

---

### B10. Connections Screen — Spinning
**File:** `app/(app)/social/index.tsx`

- Added 10-second `Promise.race` timeout to the `load()` function to prevent infinite spinner

---

### B11. Free-Tier Entry Limit — Not Refreshing After Delete
**File:** `app/(app)/create.tsx`

- Entry limit check moved from `useEffect` (ran once on mount) to `useFocusEffect` (re-runs every time the tab is focused)
- `entryLimitReached` resets to `false` on each focus so it re-evaluates after the user deletes entries

---

### B12. Prompts Sheet — "Saving…" Stuck + AI Spinner Stuck
**Files:** `src/components/CreatePromptSheet.tsx`, `src/hooks/usePromptLibrary.ts`

- `CreatePromptSheet.reset()` now includes `setIsSaving(false)` (was missing — "Saving…" persisted after closing)
- `handleSave` uses `Promise.race` with 15-second timeout; catches explicitly reset `isSaving`
- `refreshAiPrompts` in `usePromptLibrary` uses `Promise.race` with 15-second timeout; `finally` block resets both `isLoadingAi` and `aiInFlight.current`

---

### B13. Create Screen — Location Left-Aligns After Set
**File:** `app/(app)/create.tsx`

- Location `TouchableOpacity`: added `alignSelf: 'center'`, `maxWidth: '70%'`
- Location `Text`: added `flex: 1`

---

### B14. Create Screen — Tags Popup Persists When Typing Body
**File:** `app/(app)/create.tsx`

- Tag suggestions and input row now only render when `showTagArea` is true
- Body `TextInput`: added `onFocus={() => setShowTagArea(false)}`

---

### B15. Change Password — Email Not Shown
**File:** `app/(app)/profile/settings/change-password.tsx`

- Added `useAuthStore` import and `const { user } = useAuthStore()`
- Added a read-only email display card above the password fields showing `user?.email`

---

### B16. Signup Screen — Logo/Tagline Spacing
**File:** `app/(auth)/signup.tsx`

- Logo reduced from `200×200` to `140×140`
- Header gap reduced from `spacing.sm` (8px) to `4`

---

### B17. Onboarding Questions — 5 UI Fixes + Critical Stuck Bug
**Files:** `app/(auth)/onboarding/questions.tsx`, `app/(auth)/onboarding/thank-you.tsx`, `src/services/auth.service.ts`, `src/hooks/useAuth.ts`

**UI fixes:**
- Q1 motivation options: `fontSize={14}` (30% larger)
- Q2 "Add your subject" text input: `textAlign="center"`
- Q3 reminder options: `fontSize={13}` (20% larger)
- Q4 birthday: added gap + `showDatePicker` state; picker hidden until user taps "Add my day." button (birthday stays null if never tapped)
- "Go back to questions" now uses `router.replace('/(auth)/onboarding/questions')` instead of `router.back()` (which was bouncing back to the journal)

**Critical stuck bug** (users stuck on step 1, couldn't complete onboarding):
- `authService.getProfile` retry used `.single()` which throws on 0 rows → cascade failure. Fixed with `.maybeSingle()`
- `authService.completeOnboarding` changed from `update` to `upsert` with `id` field — handles case where profile row doesn't exist yet
- Added `clearStaleSession()` to `useAuth.ts`: calls `supabase.auth.getUser()` server-side to validate JWT; if invalid, signs out to unblock the app. Called both when `!profile` after a successful load and in the `loadUserData` catch block

---

### B18. Login Screen — Tagline Copy
**File:** `app/(auth)/login.tsx`

- Tagline changed: `"For the moments worth keeping."` → `"Your story lives here."`

---

## DB Migrations Applied to Production (This Session)

| Migration | Description | Status |
|---|---|---|
| `030_backfill_bidirectional_connections.sql` | Creates missing inverse `journal_members` rows for existing accepted connections | ✅ Applied |
| `031_fix_remaining_cascade_deletes.sql` | Adds `ON DELETE CASCADE` to `comments.author_id` and `invitations.invited_by` | ✅ Applied |

---

## Edge Functions Deployed (This Session)

| Function | Change | Status |
|---|---|---|
| `accept-invitation` | Bidirectional connection logic added | ✅ Deployed |

---

## Immediate Next Steps

1. **Commit all changes** — 25 modified files + 2 untracked migrations are ready
2. **Push to GitHub** — `git push origin main`
3. **Trigger Build #19** — `eas build --platform ios --profile production`
4. **Submit to TestFlight** — `eas submit --platform ios --latest`
5. **Test the confirmation email flow** — sign up with a fresh email, click the link, confirm it routes straight to onboarding step 1/4

---

## Outstanding Issues / Not Yet Done

- **App Store submission** — screenshots, description, keywords, privacy nutrition labels, age rating, App Review submission
- **Android** — blocked on user completing Firebase + Play Console setup (see Android section)
- **Voice memo transcription end-to-end** — create entry with voice memo → wait ~15s → open detail view → transcript should appear. Not verified in TestFlight.
- **Build #19 simulator limitations** — video warning, video thumbnail, hold-to-reorder, lightbox pinch-to-zoom still require physical device

---

## Android — Pending User Actions

Code is complete. Blocked on:
1. **Firebase** — create project, download `google-services.json`, place in repo root
2. **Google Play Console** — create app, set up internal track
3. **SHA-256 fingerprint** — run `eas credentials --platform android`, add to Firebase
4. **RevenueCat Android key** — add `goog_xxxx` key to EAS as `EXPO_PUBLIC_RC_ANDROID_KEY`
5. **Play Store subscription products** — `com.echois.plus.monthly` + `com.echois.plus.annual`

---

## Key Files

| File | Purpose |
|---|---|
| `app/_layout.tsx` | Root routing logic — 3 states: no session → landing, session + incomplete → onboarding, session + complete → feed |
| `app/auth/callback.tsx` | Handles email confirmation + password reset deep links (PKCE code exchange) |
| `app/(auth)/signup.tsx` | Sign up screen |
| `app/(auth)/onboarding/questions.tsx` | 4-step onboarding stepper |
| `app/(app)/_layout.tsx` | Tab bar layout |
| `app/(app)/create.tsx` | Entry creation — media, location, tags, voice, prompts |
| `app/(app)/feed/[id].tsx` | Entry detail sheet (feed) |
| `app/(app)/shelf/index.tsx` | Shelf archive — search, filter by journal, quarter view |
| `app/(app)/shelf/[id].tsx` | Entry detail sheet (shelf) |
| `app/(app)/social/index.tsx` | Connections feed |
| `app/(app)/profile/settings/subscription.tsx` | RevenueCat paywall |
| `app/invite/[token].tsx` | Deep link invite acceptance |
| `src/components/VoiceMemoPlayer.tsx` | Audio player — waveform, playback, transcript (scrollable + editable) |
| `src/components/MediaViewer.tsx` | Photo/video/audio viewer in entry detail |
| `src/components/CreatePromptSheet.tsx` | Custom + AI prompt sheet in create flow |
| `src/hooks/useAuth.ts` | Auth listener + session bootstrap + stale session detection |
| `src/hooks/useShelf.ts` | Shelf data — multi-journal fetch, quarter grouping, search |
| `src/hooks/useSubscription.ts` | Tier flags: `isPlus`, `canUseVoice`, `canUseTags`, etc. |
| `src/services/auth.service.ts` | Auth + profile operations |
| `src/services/transcription.service.ts` | Voice transcription — trigger, poll, update transcript |
| `src/store/auth.store.ts` | Zustand auth store — session, profile, subscription, isLoading |
| `supabase/functions/accept-invitation/index.ts` | Accepts invite + creates bidirectional connection |
| `supabase/functions/transcribe/index.ts` | Edge Function — audio → Claude transcription |
| `supabase/functions/revenuecat-webhook/index.ts` | RevenueCat events → DB tier updates |
| `supabase/migrations/` | 031 migrations total (030 + 031 applied this session) |

---

## Environment Variables

**EAS production environment:**
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_RC_IOS_KEY`
- `EXPO_PUBLIC_SENTRY_DSN`

**Supabase Edge Function secrets:**
- `SUPABASE_SERVICE_ROLE_KEY` (auto-injected)
- `ANTHROPIC_API_KEY`
- `LOOPS_API_KEY`
- `REVENUECAT_WEBHOOK_AUTH_TOKEN`

---

## Subscription Model

| Tier | Price | Limits |
|---|---|---|
| Free | $0 | 10 entries/month, 1 photo/entry, no video/voice/tags/archive |
| Plus | $7.99/mo or $74.99/yr | Unlimited entries, 5 photos + 2 videos/entry, voice memos, tags, archive, shared journals |

- 14-day free trial on Plus (first-time subscribers only)
- Enforced at DB level via triggers + RevenueCat webhook → `subscriptions` table

---

## Design System (Quick Reference)

- **Background:** `#F5F0E8` (warm parchment)
- **Ink:** `#141414`
- **Terracotta:** `#B87333` — buttons, CTA, rule bars, waveform progress
- **Burgundy:** `#6B1414` — Plus badge only
- **Fonts:** Fraunces bold italic (headers/display) + DM Sans (UI/body)
- **Wordmark:** `EchOis.` — capital O, no illustrations ever in empty states
