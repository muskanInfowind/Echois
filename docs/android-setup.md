# Android Launch Setup

Targeting simultaneous iOS + Android release.

## What's Done (code complete)

- `app.json` android section: `googleServicesFile`, correct permissions, `intentFilters` for App Links (`https://echois.app/invite/*`)
- `eas.json`: Android build type `app-bundle` (Play Store format), submit profile with `track: internal`
- `cloudflare/.well-known/assetlinks.json`: Android App Links file created (needs SHA-256 fingerprint to be filled in)
- `cloudflare/_headers`: Content-Type for assetlinks.json added
- `google-services.json`: Placeholder template in project root (must be replaced with real file from Firebase)
- `.gitignore`: `google-services.json` and `google-play-service-account.json` excluded from git
- Video recording/upload, KeyboardAvoidingView — all already cross-platform

## Pending — User Actions Required

### 1. Firebase
- Go to console.firebase.google.com
- Create project "Echois"
- Add Android app with package name `com.echois.app`
- Download `google-services.json`
- Replace placeholder in project root

### 2. Google Play Console
- Go to play.google.com/console
- Create new app
- Set up internal testing track
- Create a service account and download the key as `google-play-service-account.json` → save to project root

### 3. First EAS Android Build
```bash
eas build --platform android --profile production
```
After build completes:
```bash
eas credentials --platform android
```
Copy the SHA-256 fingerprint → replace `REPLACE_WITH_SHA256_FINGERPRINT` in `cloudflare/.well-known/assetlinks.json` → redeploy Cloudflare.

### 4. Submit to Play Store
```bash
eas submit --platform android --profile production
```

## Important Note: Google Play Billing
Google Play Store policy prohibits using Stripe for in-app digital subscriptions. Subscriptions are currently shown as "Coming Soon" on Android so this is not blocking launch, but must be implemented before enabling subscriptions on Android.
