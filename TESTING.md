# Echois Beta Testing Guide

## Tester Roster

| Group | Count | Tier | Profile |
|---|---|---|---|
| Free | 2 | `free` | Solo users, casual journalers |
| Plus | 3 | `plus` | Regular journalers who'd use voice + photos |
| Family | 1 pair (2 accounts) | `family` | A couple or parent+adult child |
| **Total** | **7–8 people** | | |

---

## Setup Instructions (for you, per tester)

### Before they sign up
1. Share the install link from expo.dev (QR code on the build page)
2. They tap the link on their iPhone → installs the Echois dev app

### After they sign up
1. Supabase dashboard → **Table Editor → `profiles`** → find them by name/email → copy their `id`
2. **Table Editor → `subscriptions`** → filter by `user_id` → set `tier` to their assigned value
3. Text them: "You're all set — close and reopen the app and your plan will be active."

### For family pairs
Both people need to sign up independently, then:
1. Set both to `family` tier in Supabase
2. One person creates a journal in the app
3. They invite the other via the invite flow (journal settings → add co-author)
4. The second person accepts from their phone

---

## What Each Group Should Test

### Free testers (2 people)
Core loop + limits. These testers validate that the app works for someone who never pays.

- [ ] Sign up and complete onboarding
- [ ] Create 3–5 entries with text only
- [ ] Add 1 photo to an entry (should work)
- [ ] Try to add a 2nd photo to the same entry (should be blocked)
- [ ] Create entries until the 10/month limit is hit (or at least try a few)
- [ ] Browse the feed — scroll, tap into entries
- [ ] Try to access The Shelf (should prompt to upgrade)
- [ ] Try to use voice recording (should prompt to upgrade)
- [ ] View their profile and subscription screen

### Plus testers (3 people)
Full feature set minus the shared journal. These testers validate the core paid experience.

- [ ] Sign up and complete onboarding
- [ ] Create entries with multiple photos (up to 5 per entry)
- [ ] Record a voice memo on an entry — wait for transcription to appear
- [ ] Add tags to entries
- [ ] Browse The Shelf (archive view)
- [ ] Use written + voice in the same entry
- [ ] Create 10+ entries and confirm no limit hit
- [ ] Edit an existing entry
- [ ] Delete an entry
- [ ] View their profile and subscription screen

### Family testers (1 pair)
Shared journal flow. These testers validate the co-author and social experience.

- [ ] Both sign up independently
- [ ] One creates a journal and invites the other
- [ ] Second person accepts the invite
- [ ] Both post entries — confirm they appear in each other's feed
- [ ] Both add photos, voice memos
- [ ] View the shared journal / "Our Journal" space
- [ ] Check that entries from both authors appear correctly
- [ ] Try the full Plus feature set (both should have it)

---

## Feedback to Collect

### After their first session (day 1–2)
Send them these questions:

1. **First impression** — What was your reaction when you first opened the app?
2. **Onboarding** — Was signup and setup clear? Anything confusing?
3. **Creating an entry** — How did it feel? What did you use (text, photo, voice)?
4. **Anything broken?** — Did anything not work, crash, or look wrong?

### After a week of use
5. **Did you come back?** — Did you open it more than once without being prompted?
6. **What made you want to add an entry?** — What triggered it?
7. **What stopped you?** — Was there a moment you wanted to journal but didn't? Why?
8. **Missing features** — What did you wish the app could do that it can't?
9. **Free testers only** — Did you feel like you needed to upgrade? What would have made you pay?
10. **Plus/Family testers only** — Was the plan worth it? What feature got the most use?

### Specific things to watch for
- Does voice transcription arrive quickly enough to feel magical, or does it feel broken?
- Do photos feel right in the feed layout (NYT grid rhythm)?
- Does the onboarding feel too long, too short, or just right?
- Is "The Shelf" discoverable — do people find it without being told?
- For family: does the shared feed feel meaningful or just like two separate journals?

---

## How to Collect Feedback

**Option A (easiest):** Text them directly. These are people who know you — a voice note or casual text conversation gets better answers than a form.

**Option B:** Send a short Notion form or Google Form after their first week. Good for getting written answers you can review later.

**What not to do:** Don't watch over their shoulder or ask them to narrate while they use it. Let them use it naturally, then ask questions after.

---

## Known Limitations During Testing

- Subscriptions are manually set — there's no way to upgrade in-app yet (shows "coming soon")
- This is a development build, not the final App Store version
- If the app crashes or freezes, ask them to force-close and reopen it, then let you know what they were doing
