# Echois — Product Spec (MVP)

## App Name

Echois

---

## App Summary

Echois is a personal photo and memory journal designed with an editorial aesthetic. It allows users to document life through multiple forms of media—photo, video, written entries, and voice recordings—without forcing them to choose a single format.

Echois makes documenting life effortless by reducing the friction of capturing memories for busy parents. While users can invite close friends and family to contribute or view shared moments, the product is fundamentally designed as a private life archive first, with selective social sharing layered on top.

In a future phase, Echois will offer a high-end printed quarterly magazine compiling a user's memories into a beautifully designed editorial artifact.

---

## Target Users

**Primary:**
Parents documenting family life.

**Secondary:**
- Travelers documenting trips
- Students documenting personal growth
- Couples documenting relationships

---

## Problem

Existing memory apps fragment life across platforms and media types.

Photo apps prioritize images but lack narrative depth. Journaling apps emphasize writing but ignore other forms of capture. Voice notes, photos, videos, and reflections are often scattered across camera rolls, note apps, cloud storage, and messaging threads.

Camera rolls have also become overwhelming repositories rather than meaningful archives.

Many journaling apps attempt to motivate usage through guilt ("don't forget these precious years"), which creates pressure instead of reducing friction.

Users need a single place to capture and revisit memories naturally, regardless of format.

---

## Solution

Echois provides a flexible memory system where users can start documenting in whatever format is easiest in the moment.

Entries can begin as:
- Photo or video
- Written entry
- Voice recording

Users can then add additional media later, such as attaching photos to a voice recording or adding narration to a photo.

Voice recordings can be automatically transcribed into written entries, allowing busy parents to document moments quickly without typing.

Entries are organized into chapters of life through a time-based archive called The Shelf, helping users revisit memories without feeling overwhelmed.

Users may optionally invite close friends or family members into their circle to view or contribute to shared memories.

---

## Core Features (MVP)

### 1. Create Memory Entries

Users can create entries either freeform or using prompts.

**Entry creation — start with:**
- Photo(s) or video(s)
- Written entry
- Voice recording

**Then optionally add:**
- Additional photos or videos
- Written context
- Voice memo narration

**Entry rules:**
- Maximum 5 photos/videos per entry
- Audio recordings can be transcribed to text
- Media can be added later

Prompts help users begin entries if they are unsure what to write.

---

### 2. Personal Story Feed

The main feed defaults to the user's Personal Story, displaying their entries chronologically.

A toggle allows switching between:
- **Personal Story** (default)
- **Shared Stories** (entries visible to invited contributors)

The feed should feel visually clean and editorial, similar to modern photo apps, but optimized for storytelling rather than social engagement.

Contributors may add context to shared entries (example: a grandparent adding a voice memory about the day).

---

### 3. Archive Page — "The Shelf"

The Shelf displays a user's entire archive in an organized timeline.

**Features:**
- Organized by year → quarter
- Users can optionally name each quarter
- Accordion-style zoom navigation (expand from year → quarter → entries)

**Filters:**
- Photos
- Video
- Audio
- Written entries

This view prioritizes clarity and long-term reflection rather than infinite scrolling.

---

### 4. Profile + Author Page

Users have an Author Profile which includes:
- Name
- Bio
- Motivation for journaling
- Family tags (optional tags indicating who memories relate to)

Profile information can be edited anytime.

---

## User Roles

### Owner
Full permissions.

Can:
- Create/edit/delete entries
- Invite co-authors and contributors
- Manage privacy settings

### Co-Author
Full collaborative access.

Can:
- Create entries
- Edit entries
- Delete entries
- Invite contributors

Example: partner or spouse.

### Contributor
Limited access.

Can:
- View shared entries
- Add comments or voice memories to shared posts

Cannot:
- Edit entries
- Delete entries
- View private entries

Example: grandparents or extended family.

---

## User Flow

### Step 1 — App Download
User downloads Echois.

### Step 2 — Account Creation
User creates account using:
- Email
- Google login (optional)

User accepts terms and privacy policy.

### Step 3 — Onboarding Questionnaire
Onboarding establishes the user's motivation and journaling context. Maximum 8 questions.

1. What should we call you, our author?
2. What are you most excited to document right now? *(growing family / travel adventures / personal life chapter)*
3. Who are you creating this journal for? *(my future self / my children / close family)*
4. How do you usually capture memories? *(photos / writing / voice notes / a mix)*
5. Would you like to invite a co-author? *(example: partner or spouse)*
6. Would you like to invite anyone else to follow along as a contributor? *(example: grandparents or close friends)*
7. How often would you like reminders to document memories? *(daily / weekly / only when prompted)*
8. What should your journal be about right now? *(short optional reflection that seeds prompt suggestions)*

### Step 4 — Permissions
User is prompted to enable:
- Camera
- Photo library
- Microphone
- Location (optional)
- Push notifications

### Step 5 — First Entry
User is encouraged to create their first entry.

A short tutorial shows:
- Freeform entry
- Prompted entry
- Adding media
- Voice transcription

### Step 6 — Paywall
After onboarding and first entry, users see the subscription tier options.

---

## Monetization

### Free
- 10 entries per month
- 1 photo per entry
- Written entries
- 3 basic prompts per month
- No voice, no video, no tags, no archive
- Invite contributors (view-only)

### Plus ($6.99/month)
- Unlimited entries
- Up to 5 photos per entry
- Voice memos + transcription
- Video uploads
- Tags
- Full archive access (The Shelf)
- 25GB storage
- Expanded prompt library

### Family ($12.99/month)
- Everything in Plus
- 1 co-author (partner/spouse)
- Our Journal — shared family space
- Unlimited storage
- Priority print export (future feature)

---

## Platform

**Mobile launch:**
- iOS
- Android

**Built using:**
- React Native (Expo)

**Backend:**
- Supabase (Postgres + Storage)

**AI services:**
- Anthropic (Claude models)

**Payments:**
- Stripe

---

## Data Privacy

Echois prioritizes user privacy and data ownership.

**Principles:**
- Entries are private by default
- Users explicitly choose which entries to share
- No public discovery or public profiles
- All social interactions occur through invitation only

**User data protections:**
- Encrypted media storage
- Secure authentication
- Strict access permissions

**Location tagging:**
- Optional
- Only used for memory context
- Users may disable location tracking at any time

---

## MVP Goal

At launch, users must be able to:

1. Create memory entries (photo, video, text, audio)
2. View memories in their personal story feed
3. Share entries with invited contributors
4. Browse all memories in The Shelf archive
5. Edit their profile and preferences

---

## Not Included in MVP

Future roadmap features include:

### Printed Quarterly Magazine
Users will be able to compile entries into a high-quality printed magazine summarizing each quarter of their lives. The product design will prepare for this feature by structuring entries around quarters and chapters.

### Handwriting Transcription
Premium users may upload handwriting samples to generate journal entries in their own handwriting style.

### Email Updates to Connections
Users may allow invited contributors to subscribe to periodic updates such as:
- "Moments you missed" summaries
- "Breaking news" updates

### Web Version
Future web platform allowing:
- Journal editing
- Archive browsing
- Magazine layout editing

---

## Competitors

Apps addressing related use cases:
- Chatbooks
- Qeepsake
- Tinybeans

Echois differentiates by combining multi-media capture, private archives, and editorial storytelling.

---

## Feature Spec Template

Use this format when writing new features:

```
FEATURE NAME
[Name of the feature]

USER STORY
As a [user type], I want to [action] so I can [outcome].

BEHAVIOR
[Step-by-step description of what happens]

DATA REQUIRED
[List of data fields needed]

DATABASE TABLE
[Table name]

EDGE CASES
[List of edge cases to handle]
```

### Example — Save Post

**FEATURE NAME**
Save Post

**USER STORY**
As a user, I want to save a post so I can view it later.

**BEHAVIOR**
1. User taps "Save"
2. Post is added to their saved list
3. Saved posts appear in a Saved tab

**DATA REQUIRED**
- User ID
- Post ID
- Timestamp saved

**DATABASE TABLE**
`saved_posts`

**EDGE CASES**
- User cannot save same post twice
- If post is deleted, remove saved reference
