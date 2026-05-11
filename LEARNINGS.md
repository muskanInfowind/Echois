# Echois — Learnings & Known Issues

Running log of bugs encountered, root causes, fixes applied, and anything still open.

---

## Resolved Bugs

### Onboarding stuck — user frozen on onboarding screen after sign-up
**Root causes (three separate issues):**
1. Missing `INSERT` RLS policy on `profiles` table — `completeOnboarding` could not write the profile row.
2. `clearStaleSession` was signing out on network errors (not just auth errors), logging the user out mid-onboarding on a flaky connection.
3. `TOKEN_REFRESHED` auth event was triggering `loadUserData`, which could clear the profile mid-flow.
4. `display_name` was not passed to `completeOnboarding`, leaving the profile incomplete.

**Fixes:**
- Migration `032_profiles_insert_policy.sql` adds `INSERT` policy.
- `clearStaleSession` now only signs out on `4xx` auth errors or `{user: null, error: null}` — never on network errors.
- `onAuthStateChange` skips `loadUserData` on `TOKEN_REFRESHED`.
- `questions.tsx` passes `display_name` from user metadata.

---

### Entry limit false positive — free users hit the limit inside a shared journal
**Root cause:** `countThisMonth` and `countTotal` relied on RLS, which includes all visible entries (including entries from shared journals the user is a member of). The limits should only count entries the user authored.

**Fix:** Both functions now accept `userId` and filter by `author_id` explicitly.

---

### Tapping "memories" count on profile went to subscription page
**Root cause:** A previous navigation call had been changed to `router.push('/(app)/profile/settings/subscription')` instead of `/(app)/feed`.

**Fix:** Restored to `router.navigate('/(app)/feed')`.

---

### Custom location stayed in input mode after saving
**Root cause:** Only `onSubmitEditing` closed the input; tapping away (`onBlur`) did not.

**Fix:** Both `onBlur` and `onSubmitEditing` now call `setShowLocationInput(false)`.

---

### AI prompt rows rendered invisible (empty rows after generating)
**Root cause:** `aiRow` style was missing `flexDirection: 'row'`. A `Text` with `flex: 1` inside a column-layout parent collapses to zero height.

**Fix:** Added `flexDirection: 'row'` and `alignItems: 'center'` to `aiRow` in `PromptPicker.tsx`.

**Secondary issue:** Stale prompt state — `setAiPrompts([])` was not called before generating new ones, so old rows persisted. Fixed by clearing state at the start of `refreshAiPrompts`.

---

### Notification frequency save showed error even when save succeeded
**Root cause:** `notificationScheduler.scheduleReminders()` was inside the `try/catch` block. If scheduling threw (e.g. permissions denied), the catch block reverted the UI and showed "could not save" even though the DB write had already succeeded.

**Fix:** Moved `scheduleReminders` call outside the try/catch as a non-fatal `.catch(() => {})`.

---

### Filter chip in "Our Journal" cut off the name
**Root cause:** The chip was a text label with `maxWidth: 72`, which truncated long names.

**Fix:** Replaced with a round letter avatar + small × badge, matching the attribution row style elsewhere in the feed.

---

### "Print / Coming soon" banner visible in Shelf
**Fix:** Removed the badge `View` from `QuarterIssueCard` in `shelf/index.tsx`.

---

### White flash / jank when switching tabs
**Root cause:** The Tabs navigator's scene container had no background color. During a tab switch React Navigation briefly shows the empty container, which defaults to white, before the incoming screen renders.

**Fix:** Added `sceneContainerStyle: { backgroundColor: colors.bg }` to `screenOptions` in `app/(app)/_layout.tsx`.

---

### Co-author could not post comments in "Our Journal"
**Root cause:** The `comments` INSERT and SELECT RLS policies checked membership in `entries.journal_id` — the entry's home (personal) journal. Co-authors are members of a separate shared journal linked via `journal_entries`. They were never in the personal journal, so all comment writes were rejected silently.

**Fix:** Migrations `033` + `034` add new policies that also allow accepted members of any shared journal (via `journal_entries`) to view and insert comments, with an `is_shared = true` guard consistent with the existing policies.

**Lesson:** When extending RLS for shared journals, always check the `journal_entries` junction table in addition to the direct `journal_id` on the entry. Migration `026` did this for entries/media/tags but missed comments.

---

### User showed as "connection" instead of "co-author" in Members screen
**Root cause:** The Members screen Connections tab loaded from `personalJournal.id` only. A person who is ALSO a co-author in a shared journal would only appear with their "connection" label since the co-author context is in a different journal.

**Fix:** When owned journals load, fetch members from all of them in parallel and build `allCoAuthorIds: Set<string>`. Connections who appear in that set get an "ALSO CO-AUTHOR" badge in the Connections list.

---

### Supabase deleted-user JWT not signed out
**Root cause:** `clearStaleSession` checked `!error && !user` (null/null) to decide whether to sign out. But Supabase returns `{user: null, error: AuthError(401)}` for deleted users — not `{user: null, error: null}`. The check missed it.

**Fix:** Now signs out if `!user` AND (`!error` OR `error.status` is 4xx).

---

---

### Simplified media picker (create screen)
**Change:** Collapsed 4 media buttons (take photo, photo library, record video, video library) into 2 (Camera + Gallery), keeping voice memo as the third button.

**Key implementation details:**
- `launchCameraAsync` returns `duration` in **seconds** on iOS; `launchImageLibraryAsync` returns it in **milliseconds** — don't divide camera duration by 1000
- `photoSlots` count must exclude video items: `media.filter(m => !m._isAudio && m.type !== 'video')` — videos counted as photos incorrectly block photo additions
- Early-exit guard logic: `photoSlots <= 0 && (!canUploadVideo || alreadyHasVideo)` — the two conditions are `&&`; using `||` in the wrong place inverts the gate
- For free-tier users, open camera in `MediaTypeOptions.Images` only — don't show video option and reject after recording
- `slice(0, maxPhotosPerEntry)` must NOT be applied to the video item being appended — a video is a separate item class and the photo cap shouldn't gate it

---

### In-app notifications log
**Change:** Added bell icon with unread dot in Feed and Social headers. Tapping opens a bottom sheet of comment notifications scoped by journal type (personal vs shared).

**Key implementation details:**
- DB trigger uses `e.is_shared` (column on `entries`) to classify 'personal' vs 'shared' — confirmed this column exists from initial schema
- Trigger runs as `SECURITY DEFINER` so it can insert into `notifications` without an INSERT RLS policy
- `useNotifications` must be instantiated **once per screen** and results passed as props to `NotificationsSheet` — if the hook runs inside the sheet AND in the screen, `markAllRead` clears the sheet's state but the screen's `unreadCount` stays non-zero and the dot persists
- `useEffect` that calls `markAllRead` on sheet open must include `markAllRead` in the deps array to avoid stale closures
- Custom type aliases (`EntryWithMedia`, `Profile`, etc.) appended to `database.ts` get wiped by every `supabase gen types` run — must re-append after each regen

---

## Open / Pending Issues

### Android setup — blocked on user actions
Code is complete. Still needs:
- Firebase project created and `google-services.json` added
- SHA-256 fingerprint from Play Console added to Firebase
- Play Console app entry created
- New EAS build targeting Android

### Universal Links — partially deployed
Code complete (`AASA` file + Cloudflare Worker). Still needs:
- Apple Team ID confirmed and set in the worker
- Cloudflare Worker deployed
- New EAS build (so the app binary includes the associated domains entitlement)

### Tab flash on first cold launch (separate from inter-tab flash)
The `sceneContainerStyle` fix resolves inter-tab flashes. There may still be a brief flash on initial cold launch before the auth state resolves. Not confirmed in testing yet.

### Blank white bounce on some tab transitions
Reported intermittently. May be resolved by the `sceneContainerStyle` fix — needs confirmation in next TestFlight build.

---

## Website / Cloudflare

### Privacy Policy and Terms of Service are served by the Cloudflare Worker, not Cloudflare Pages
**The source of truth for the live pages at `echois.app/privacy` and `echois.app/terms` is the HTML hardcoded inside `universal-links/cloudflare-worker.js`.**

The Worker route `echois.app/*` intercepts all traffic before it reaches the Pages project. The `cloudflare/` and `web/` HTML files in the repo are effectively unused for the live site.

**To update the Privacy Policy or Terms:**
1. Edit `universal-links/cloudflare-worker.js` — find `PRIVACY_HTML` or `TERMS_HTML` constants
2. Run `cd universal-links && npx wrangler deploy` to deploy
3. Also update the matching HTML in `cloudflare/privacy.html`, `cloudflare/terms.html`, `web/privacy.html`, `web/terms.html` to keep the repo in sync

---

### send-invitation: getUserByEmail doesn't exist in Supabase JS v2
**Symptom:** "Add Connection" for a co-author who already had a pending invite threw `adminSupabase.auth.admin.getUserByEmail is not a function`.

**Root cause:** The `send-invitation` Edge Function tried to call `adminSupabase.auth.admin.getUserByEmail(email)` to check if an existing invite was stale. This method doesn't exist in the Supabase JS v2 admin API.

**Fix:** Removed the stale-check entirely. When an active invite already exists for an email, the function now returns 409 directly. The removed logic (re-allow invite if member was removed) was a rarely-triggered edge case.

**Lesson:** Supabase JS v2 admin API has `getUserById`, `listUsers`, `createUser`, `deleteUser` — no `getUserByEmail`. To look up by email, query via a `security definer` SQL function.

---

### Nested TouchableOpacity causes accidental action on row tap
**Symptom:** Tapping a co-author's name (to open the detail sheet) was sometimes triggering `inviteCoAuthorAsConnection` instead.

**Root cause:** The "Add Connection" button (`TouchableOpacity` with `hitSlop={10}`) was nested inside the row's outer `TouchableOpacity`. React Native's responder system can misroute touches when inner hit areas overlap or when wrapped in a custom PanResponder (`SwipeableRow`).

**Fix:** Changed the outer row to a plain `View`. The tappable area (avatar + name) is a `TouchableOpacity` with `flex: 1`. The "Add Connection" button sits beside it as a sibling — no nesting, no ambiguity.

**Lesson:** Never nest `TouchableOpacity` inside `TouchableOpacity` for semantically different actions. Use a `View` row with sibling touchables instead.

---

### Expo SDK 54 notification trigger format
**Symptom:** Daily/weekly local reminder notifications weren't firing on TestFlight.

**Root cause:** `as any` cast was used to pass the trigger object. The actual runtime requires the typed `SchedulableTriggerInputTypes` enum from `expo-notifications`.

**Fix:**
```ts
trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 20, minute: 0 }
trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour: 10, minute: 0 }
```
**Lesson:** Don't cast notification triggers with `as any`. The typed enum is required for the scheduler to recognize the trigger type correctly.

---

### supabase gen types appends CLI update notice to stdout
**Symptom:** After running `supabase gen types typescript --project-id ...`, the output file had trailing lines about a CLI update, breaking TypeScript.

**Root cause:** The CLI wrote an update notice to stdout (not stderr), which was captured in the output file.

**Fix:** Pipe through `head -N` to strip trailing noise, OR manually restore the file from git and hand-edit to add new columns.

**Lesson:** Never pipe `supabase gen types` directly to a file without verifying the output is clean. Check the last 10 lines of the generated file before using it.

---

### Custom type aliases in database.ts are wiped by supabase gen types
**Root cause:** `src/types/database.ts` contains both auto-generated table types AND hand-crafted aliases (`EntryWithMedia`, `Subscription`, `Profile`, etc.). Running `supabase gen types` overwrites the entire file and loses the custom aliases.

**Fix pattern:** Always restore from git first (`git show HEAD:src/types/database.ts > src/types/database.ts`), then manually add new columns to the existing hand-crafted types file. Never generate fresh.

---

## Key Architectural Learnings

- **RLS for shared journals:** Always check both `entries.journal_id` (home journal) AND `journal_entries` (cross-posted). Shared journal members are never in the personal journal's `journal_members`.
- **Entry limits:** `countThisMonth`/`countTotal` must filter by `author_id`, not rely on RLS visibility — RLS for shared journals inflates the count.
- **`clearStaleSession`:** Supabase returns an `AuthError` (not null) for deleted user JWTs. The null-check alone is insufficient.
- **React Native flex:** `flex: 1` on a `Text` collapses to zero height unless the parent has `flexDirection: 'row'`.
- **Tab navigator background:** Set `sceneContainerStyle: { backgroundColor }` on the Tabs navigator, not just on individual screen containers.
- **Supabase migrations:** Always add `DROP POLICY IF EXISTS` before `CREATE POLICY` to make migrations idempotent. Postgres has no `CREATE POLICY IF NOT EXISTS`.
- **Supabase JS v2 admin API:** Has `getUserById`, `listUsers`, `createUser`, `deleteUser` — no `getUserByEmail`. Look up by email via a `SECURITY DEFINER` SQL function instead.
- **Nested TouchableOpacity:** Never nest touchables for different actions. Use a `View` row with sibling `TouchableOpacity` elements.
- **Expo notifications triggers:** Must use `SchedulableTriggerInputTypes` enum — `as any` cast causes silent failure on device.
- **promo_ends_at pattern:** Promotional Plus access tracked as `promo_ends_at timestamptz` on `subscriptions`. App checks RC entitlements first, then falls back to promo. Both can be active simultaneously (promo extends beyond billing end).
- **Referral tracking:** `profiles.referred_by` set once on first invite acceptance via `accept-invitation` Edge Function. First-inviter wins — subsequent invites don't overwrite it. RC webhook reads this to award promo credit on `INITIAL_PURCHASE`.
