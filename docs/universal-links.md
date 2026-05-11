# Universal Links Setup

Universal Links allow invite links in emails to open the app directly. Custom scheme `echois://` links are blocked by Gmail and Outlook — `https://echois.app/invite/TOKEN` via Universal Links opens the app from email without being blocked.

## What's Done

- `app.json` has `associatedDomains: ["applinks:echois.app"]` in the ios section
- AASA file at `cloudflare/.well-known/apple-app-site-association` with Team ID `MAGSG375ZS`
- `cloudflare/_headers` sets correct `Content-Type: application/json` for the AASA file
- Cloudflare Worker at `universal-links/cloudflare-worker.js` serves the invite landing page

## Pending — User Actions Required

### 1. Deploy Cloudflare Worker
Deploy the `cloudflare/` folder to Cloudflare Pages as a static site on `echois.app`.

### 2. Verify AASA
After deploy, confirm this returns JSON (not HTML):
```
https://echois.app/.well-known/apple-app-site-association
```

### 3. New EAS Build
A new production build is required so the app binary includes the `applinks:echois.app` associated domains entitlement:
```bash
eas build --platform ios --profile production
```

### 4. Test Invite Landing Page
Open an invite link in Safari on a device **without** Echois installed — should see the branded landing page with "Open in Echois" and "Download on the App Store" buttons.
