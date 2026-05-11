# Echois Design System

## Aesthetic
Editorial, quiet, premium, intimate, timeless.
References: NYT app (feed layout, auth screen), VSCO (spacing, nav, restraint), Day One (settings/profile structure — not the colors).
Never: playful, colorful, illustrated, cartoon.

## Colors

| Token | Hex | Use |
|---|---|---|
| bg | #F5F0E8 | All screen backgrounds (warm parchment) |
| surface | #FFFFFF | Cards, modals, input fields |
| ink | #141414 | Primary text + primary buttons |
| inkSecondary | #6B6660 | Dates, metadata, captions |
| inkTertiary | #ABABAB | Placeholders, disabled |
| border | #E2DDD6 | Dividers, input borders |
| taupe | #B8AFA0 | Tags, pills, secondary badges |
| terracotta | #6B1414 | Premium badge + unread dot ONLY — nowhere else |

No yellow, no blue, no green in the app UI.

## Typography

| Token | Face | Weight | Style | Use |
|---|---|---|---|---|
| display | Fraunces | 700 | Italic | Entry titles in feed/detail |
| heading | Fraunces | 700 | Italic | Screen headers, section titles |
| subheading | Fraunces | 600 | Roman | Section labels, card headers |
| body | Inter | 400 | Roman | Body text, paragraph content |
| ui | Inter | 500 | Roman | Buttons, labels, nav |
| uiBold | Inter | 700 | Roman | Bold UI labels |
| meta | Inter | 400 | Roman, tracking+1, UPPERCASE | Dates (01.01.2026 style), tags |
| serif | Fraunces | 400 | Roman | Secondary serif use |

## Wordmark
`EchOis.` — Fraunces bold italic, mixed case (capital O, not zero), with period. Used on splash, auth screens, feed header.

## Navigation
- 4 tabs: Feed, Shelf, Create (+), Profile
- NO labels — icons only
- Thin stroke icons (not filled)
- Active: #141414 | Inactive: #ABABAB
- No border on tab bar — hairline separator only

## Feed Card Rhythm (NYT-style mixed grid)
Row 1: Full-width hero (4:3)
Row 2: Two half-width cards side by side
Row 3: Full-width portrait (3:4)
Row 4: Two half-width cards
...repeat

Fraunces bold italic title below image. Meta-style date ABOVE title. No card borders — whitespace separates.

## Empty States
- Centered, generous vertical space
- One Fraunces serif line (24px): e.g. "Your story starts here."
- One Inter line max (15px, secondary color)
- Full-width black button below
- NO illustrations, NO icons (except feed empty which uses a subtle book icon at low opacity)

## Auth Screens
- Wordmark at top (EchOis.)
- Email + Password fields (clean, minimal border)
- Full-width black primary button
- Inline text link below
- Background: #F5F0E8

## Onboarding Screens
- Full-bleed background photo or warm parchment
- White floating card overlay from bottom
- One question per screen in Fraunces bold italic
- Progress indicator
- Black CTA button in card

## Profile / Settings
- Grouped list sections
- Clean list rows with Inter labels
- No colors, no icons with color
- Subtle border separators (hairline)

## Spacing
- Horizontal screen margin: 20px
- Card padding: 16px
- Section gap: 32px
- Generous vertical breathing room — never feel dense
