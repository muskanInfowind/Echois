/**
 * Cloudflare Worker — serves the Apple App Site Association file,
 * Privacy Policy, and Terms of Service for echois.app
 *
 * Deploy: Cloudflare Dashboard → Workers → echois-well-known → Edit code → paste → Deploy
 * Route: echois.app/* → this worker
 */

const AASA = JSON.stringify({
  applinks: {
    details: [
      {
        appIDs: ["MAGSG375ZS.com.echois.app"],
        components: [
          {
            "/": "/privacy",
            exclude: true,
            comment: "Legal pages open in browser only"
          },
          {
            "/": "/terms",
            exclude: true,
            comment: "Legal pages open in browser only"
          },
          {
            "/": "*",
            comment: "Match all other paths — auth callbacks, invite links, etc."
          }
        ]
      }
    ]
  }
})

const PRIVACY_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy — Echois</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,600;1,400;1,700&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root { --bg: #F5F0E8; --ink: #141414; --ink-secondary: #3A3530; --ink-tertiary: #8A8077; --border: #DDD8CE; --terracotta: #B87333; }
    body { background: var(--bg); color: var(--ink); font-family: 'DM Sans', sans-serif; font-weight: 300; line-height: 1.7; font-size: 16px; }
    header { border-bottom: 1px solid var(--border); padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; }
    .wordmark { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: 22px; color: var(--ink); text-decoration: none; letter-spacing: -0.5px; }
    .wordmark span { color: var(--terracotta); }
    nav a { font-family: 'DM Sans', sans-serif; font-size: 13px; color: var(--ink-tertiary); text-decoration: none; letter-spacing: 0.3px; }
    nav a:hover { color: var(--ink); }
    main { max-width: 680px; margin: 0 auto; padding: 64px 24px 96px; }
    .eyebrow { font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 500; letter-spacing: 2px; text-transform: uppercase; color: var(--ink-tertiary); margin-bottom: 16px; }
    h1 { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: clamp(36px, 6vw, 52px); color: var(--ink); letter-spacing: -1px; line-height: 1.1; margin-bottom: 12px; }
    .subtitle { font-size: 15px; color: var(--ink-tertiary); margin-bottom: 56px; padding-bottom: 40px; border-bottom: 1px solid var(--border); }
    h2 { font-family: 'Fraunces', serif; font-weight: 600; font-size: 20px; color: var(--ink); letter-spacing: -0.3px; margin-top: 48px; margin-bottom: 14px; }
    p { color: var(--ink-secondary); margin-bottom: 16px; }
    ul { color: var(--ink-secondary); padding-left: 20px; margin-bottom: 16px; }
    li { margin-bottom: 8px; }
    a { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; }
    footer { border-top: 1px solid var(--border); padding: 24px; display: flex; gap: 24px; justify-content: center; font-size: 13px; color: var(--ink-tertiary); }
    footer a { color: var(--ink-tertiary); text-decoration: none; }
    footer a:hover { color: var(--ink); }
  </style>
</head>
<body>
  <header>
    <a href="/" class="wordmark">EchOis<span>.</span></a>
    <nav><a href="/terms">Terms of Service</a></nav>
  </header>
  <main>
    <p class="eyebrow">Legal</p>
    <h1>Privacy Policy</h1>
    <p class="subtitle">Last updated: May 1, 2026</p>
    <p>Echois is a private family memory journal. We built it to help you preserve the moments that matter most, and we take the privacy of your personal memories seriously. This policy explains what information we collect, how we use it, and the choices you have.</p>
    <h2>Information We Collect</h2>
    <p>We collect the following types of information when you use Echois:</p>
    <ul>
      <li><strong>Account information.</strong> Your email address, display name, and profile details you provide during sign-up and onboarding.</li>
      <li><strong>Journal content.</strong> Text entries, photos, videos, and audio recordings you add to your journal. This content is private to you and only visible to people you explicitly invite to a shared journal.</li>
      <li><strong>Voice transcripts.</strong> If you use voice memos and have an active Plus subscription, your audio recordings are sent to OpenAI for transcription using the Whisper model. Transcripts are stored in your private journal. Audio is processed solely for transcription and is not used to train AI models.</li>
      <li><strong>Photo descriptions.</strong> If you enable AI photo analysis, photos may be sent to Anthropic's Claude to generate descriptive text. This is optional and only occurs with your consent.</li>
      <li><strong>Location data.</strong> If you choose to tag a memory with a location, we store the city and region you enter or confirm. We do not collect precise GPS coordinates without your action.</li>
      <li><strong>Subscription information.</strong> In-app purchases are processed by Apple (iOS) or Google (Android) and managed by RevenueCat. We receive your subscription status and tier but do not store credit card or payment details.</li>
      <li><strong>Usage and diagnostic data.</strong> Basic crash reports and performance data collected by Sentry. This does not include the content of your journal entries.</li>
      <li><strong>Device information.</strong> Device type, operating system version, and push notification tokens used to deliver optional daily prompts and reminders.</li>
    </ul>
    <h2>How We Use Your Information</h2>
    <ul>
      <li>To provide, maintain, and improve the Echois service.</li>
      <li>To sync your journal content securely across your devices.</li>
      <li>To deliver optional daily writing prompts and notifications you have opted into.</li>
      <li>To manage your subscription and unlock Plus features.</li>
      <li>To diagnose technical issues, fix bugs, and prevent abuse.</li>
      <li>To send you transactional emails such as journal sharing invitations and account notices.</li>
    </ul>
    <h2>How We Share Your Information</h2>
    <p>We do not sell your personal information. We share data only with the following third-party service providers that help us operate Echois:</p>
    <ul>
      <li><strong>Supabase</strong> — database, authentication, file storage, and backend infrastructure.</li>
      <li><strong>RevenueCat</strong> — subscription management and in-app purchase processing.</li>
      <li><strong>OpenAI</strong> — voice memo transcription via the Whisper API (Plus subscribers only).</li>
      <li><strong>Anthropic</strong> — optional AI photo descriptions via the Claude API.</li>
      <li><strong>Sentry</strong> — crash reporting and error diagnostics.</li>
      <li><strong>Loops</strong> — transactional email delivery (e.g., journal sharing invitations).</li>
      <li><strong>Resend</strong> — authentication email delivery (e.g., account confirmation and password reset).</li>
      <li><strong>Expo / EAS</strong> — app delivery and push notification infrastructure.</li>
    </ul>
    <p>We may also disclose information if required by law or to protect the rights, safety, and property of Echois or its users.</p>
    <h2>Journal Sharing</h2>
    <p>Echois allows you to invite others to a shared journal. When you do, invited members can read all entries in that journal. You control who has access and can remove members at any time from within the app. We never share your journal content with anyone you have not explicitly invited.</p>
    <h2>Data Retention</h2>
    <p>We retain your account and journal content for as long as your account is active. If you delete your account through the app, your data is permanently deleted within 30 days. Encrypted backups may retain data for up to 90 days following deletion.</p>
    <h2>Your Rights</h2>
    <p>You have the right to access, correct, or delete your personal information at any time. Most account and content management is available directly within the app. To request a copy of your data or complete account deletion, contact us at <a href="mailto:privacy@echois.app">privacy@echois.app</a>.</p>
    <h2>Children's Privacy</h2>
    <p>Echois is designed for adults to document their life, which may include family memories with children. Children do not create accounts or submit data directly. Echois is not directed at children under 13, and we do not knowingly collect personal information from children under 13. If you believe a child has provided us with personal information, please contact us at <a href="mailto:privacy@echois.app">privacy@echois.app</a> and we will delete it promptly.</p>
    <h2>Security</h2>
    <p>We protect your data using industry-standard measures including encrypted connections (TLS), row-level security policies in our database, and secure credential storage. No system is perfectly secure, but we continuously work to protect your information.</p>
    <h2>Changes to This Policy</h2>
    <p>We may update this policy from time to time. If we make significant changes, we will notify you through the app or by email. Continued use of Echois after changes take effect constitutes acceptance of the updated policy.</p>
    <h2>Contact</h2>
    <p>Questions about this policy? Reach us at <a href="mailto:privacy@echois.app">privacy@echois.app</a>.</p>
  </main>
  <footer>
    <a href="/">Echois</a>
    <a href="/privacy">Privacy Policy</a>
    <a href="/terms">Terms of Service</a>
    <a href="mailto:privacy@echois.app">Contact</a>
  </footer>
</body>
</html>`

const TERMS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Terms of Service — Echois</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,600;1,400;1,700&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root { --bg: #F5F0E8; --ink: #141414; --ink-secondary: #3A3530; --ink-tertiary: #8A8077; --border: #DDD8CE; --terracotta: #6B1414; }
    body { background: var(--bg); color: var(--ink); font-family: 'DM Sans', sans-serif; font-weight: 300; line-height: 1.7; font-size: 16px; }
    header { border-bottom: 1px solid var(--border); padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; }
    .wordmark { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: 22px; color: var(--ink); text-decoration: none; letter-spacing: -0.5px; }
    .wordmark span { color: var(--terracotta); }
    nav a { font-family: 'DM Sans', sans-serif; font-size: 13px; color: var(--ink-tertiary); text-decoration: none; letter-spacing: 0.3px; }
    nav a:hover { color: var(--ink); }
    main { max-width: 680px; margin: 0 auto; padding: 64px 24px 96px; }
    .eyebrow { font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 500; letter-spacing: 2px; text-transform: uppercase; color: var(--ink-tertiary); margin-bottom: 16px; }
    h1 { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: clamp(36px, 6vw, 52px); color: var(--ink); letter-spacing: -1px; line-height: 1.1; margin-bottom: 12px; }
    .subtitle { font-size: 15px; color: var(--ink-tertiary); margin-bottom: 56px; padding-bottom: 40px; border-bottom: 1px solid var(--border); }
    h2 { font-family: 'Fraunces', serif; font-weight: 600; font-size: 20px; color: var(--ink); letter-spacing: -0.3px; margin-top: 48px; margin-bottom: 14px; }
    p { color: var(--ink-secondary); margin-bottom: 16px; }
    ul { color: var(--ink-secondary); padding-left: 20px; margin-bottom: 16px; }
    li { margin-bottom: 8px; }
    a { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; }
    footer { border-top: 1px solid var(--border); padding: 24px; display: flex; gap: 24px; justify-content: center; font-size: 13px; color: var(--ink-tertiary); }
    footer a { color: var(--ink-tertiary); text-decoration: none; }
    footer a:hover { color: var(--ink); }
  </style>
</head>
<body>
  <header>
    <a href="/" class="wordmark">EchOis<span>.</span></a>
    <nav><a href="/privacy">Privacy Policy</a></nav>
  </header>
  <main>
    <p class="eyebrow">Legal</p>
    <h1>Terms of Service</h1>
    <p class="subtitle">Last updated: May 1, 2026</p>
    <p>These Terms of Service ("Terms") govern your use of Echois, a private memory journal application operated by Echois ("we," "us," or "our"). By creating an account or using the app, you agree to these Terms.</p>
    <h2>Using Echois</h2>
    <p>Echois is a personal journaling service designed for adults to document their life, which may include family memories with children. Children do not create accounts or submit data directly. You must be at least 13 years old to use Echois. By using the app, you represent that you meet this requirement.</p>
    <p>You are responsible for maintaining the security of your account credentials. Do not share your login information with others.</p>
    <h2>Your Content</h2>
    <p>You retain full ownership of everything you write, photograph, or record in Echois. By using the service, you grant us a limited license to store, display, and process your content solely to provide the service to you.</p>
    <p>You are responsible for the content you create. You agree not to use Echois to store or share content that:</p>
    <ul>
      <li>Violates any applicable law or regulation.</li>
      <li>Infringes the intellectual property rights of others.</li>
      <li>Is harmful, threatening, or abusive toward others.</li>
      <li>Contains malware or other malicious code.</li>
    </ul>
    <p>We do not review your journal content and will not access it except to the extent required to operate and maintain the service, or as required by law.</p>
    <h2>Shared Journals</h2>
    <p>Echois allows you to invite other people to access a shared journal. When you invite someone, they can view all entries in that journal. You are responsible for managing who you invite. We are not responsible for how invited members use content they can access.</p>
    <h2>Subscriptions and Billing</h2>
    <p>Echois offers a free tier and a paid Plus subscription. Paid plans are billed on a recurring basis through the Apple App Store or Google Play Store. All billing is handled by the respective app store platform and is subject to their payment terms.</p>
    <ul>
      <li>Subscriptions automatically renew unless cancelled at least 24 hours before the end of the billing period.</li>
      <li>You can manage or cancel your subscription in your device's app store account settings.</li>
      <li>We do not offer refunds for partial billing periods. Refund eligibility for app store purchases is subject to the Apple App Store or Google Play refund policies, which apply independently of our policy.</li>
    </ul>
    <p>Free tier limits (10 entries per month, 50 entries lifetime, 1 photo per entry) are enforced automatically. Upgrading to Plus removes these limits immediately and unlocks video, voice memos, tags, and shared journals.</p>
    <h2>Service Availability</h2>
    <p>We aim to keep Echois available at all times, but we do not guarantee uninterrupted service. We may temporarily suspend access for maintenance, updates, or circumstances beyond our control. We will make reasonable efforts to notify you in advance of planned downtime.</p>
    <h2>Account Termination</h2>
    <p>You may delete your account at any time through the app or by contacting us. Upon deletion, your content will be permanently removed within 30 days.</p>
    <p>We reserve the right to suspend or terminate accounts that violate these Terms, with or without notice.</p>
    <h2>Disclaimers</h2>
    <p>Echois is provided "as is" without warranties of any kind, express or implied. We do not warrant that the service will be error-free, secure, or uninterrupted. Your use of Echois is at your own risk.</p>
    <p>Echois is a personal memory and journaling tool, not a mental health service, therapy, or crisis resource. Nothing in the app constitutes professional advice of any kind. If you are experiencing a mental health emergency, please contact a qualified professional or call or text 988 (Suicide and Crisis Lifeline).</p>
    <h2>Limitation of Liability</h2>
    <p>To the fullest extent permitted by law, Echois shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising out of or related to your use of the service, including loss of data or loss of profits.</p>
    <h2>Changes to These Terms</h2>
    <p>We may update these Terms from time to time. If we make material changes, we will notify you through the app or by email. Continued use of Echois after changes take effect constitutes acceptance of the revised Terms.</p>
    <h2>Governing Law</h2>
    <p>These Terms are governed by the laws of the State of California, without regard to its conflict of law provisions.</p>
    <h2>Contact</h2>
    <p>Questions about these Terms? Contact us at <a href="mailto:privacy@echois.app">privacy@echois.app</a>.</p>
  </main>
  <footer>
    <a href="/">Echois</a>
    <a href="/privacy">Privacy Policy</a>
    <a href="/terms">Terms of Service</a>
    <a href="mailto:privacy@echois.app">Contact</a>
  </footer>
</body>
</html>`

function inviteHTML(token) {
  const deepLink = `echois://invite/${token}`
  const appStoreUrl = 'https://apps.apple.com/app/echois/id6761319889'
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You've been invited — Echois</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,600;1,400;1,700&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root { --bg: #F5F0E8; --ink: #141414; --ink-secondary: #3A3530; --ink-tertiary: #8A8077; --border: #DDD8CE; --terracotta: #B87333; }
    body { background: var(--bg); color: var(--ink); font-family: 'DM Sans', sans-serif; font-weight: 300; line-height: 1.7; font-size: 16px; min-height: 100vh; display: flex; flex-direction: column; }
    header { border-bottom: 1px solid var(--border); padding: 20px 24px; }
    .wordmark { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: 22px; color: var(--ink); text-decoration: none; letter-spacing: -0.5px; }
    .wordmark span { color: var(--terracotta); }
    main { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 64px 24px; text-align: center; }
    .rule { width: 28px; height: 2px; background: var(--terracotta); margin: 0 auto 32px; }
    h1 { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: clamp(32px, 8vw, 52px); color: var(--ink); letter-spacing: -1px; line-height: 1.1; margin-bottom: 16px; max-width: 480px; }
    p { font-size: 15px; color: var(--ink-tertiary); max-width: 380px; margin: 0 auto 40px; line-height: 1.7; }
    .btn-primary { display: inline-block; background: var(--ink); color: var(--bg); font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase; text-decoration: none; padding: 16px 32px; margin-bottom: 16px; width: 100%; max-width: 320px; }
    .btn-secondary { display: inline-block; background: transparent; color: var(--ink-tertiary); font-family: 'DM Sans', sans-serif; font-size: 13px; letter-spacing: 0.5px; text-decoration: none; padding: 12px 32px; border: 1px solid var(--border); width: 100%; max-width: 320px; }
    .btn-secondary:hover { color: var(--ink); border-color: var(--ink); }
    .actions { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; }
    footer { border-top: 1px solid var(--border); padding: 20px 24px; display: flex; gap: 24px; justify-content: center; font-size: 12px; color: var(--ink-tertiary); }
    footer a { color: var(--ink-tertiary); text-decoration: none; }
    footer a:hover { color: var(--ink); }
  </style>
</head>
<body>
  <header>
    <a href="/" class="wordmark">EchOis<span>.</span></a>
  </header>
  <main>
    <div class="rule"></div>
    <h1>You've been invited to Echois.</h1>
    <p>Open the app to accept your invitation. If you don't have Echois yet, download it first — it's free.</p>
    <div class="actions">
      <a href="${deepLink}" class="btn-primary">Open in Echois</a>
      <a href="${appStoreUrl}" class="btn-secondary">Download on the App Store</a>
    </div>
  </main>
  <footer>
    <a href="/privacy">Privacy Policy</a>
    <a href="/terms">Terms of Service</a>
  </footer>
  <script>
    // Try to open the app immediately; if it fails, the page stays visible
    window.location.href = '${deepLink}';
  </script>
</body>
</html>`
}

const ASSET_LINKS = JSON.stringify([
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.echois.app",
      "sha256_cert_fingerprints": ["A1:18:0C:FC:D0:27:49:BC:FD:11:24:3E:F3:D3:DB:33:DA:2E:BC:2C:B1:E2:DC:14:1C:F1:E7:8E:7C:B2:2E:A9"]
    }
  }
])

function authCallbackHTML(searchParamsString) {
  const deepLink = `echois://auth/callback?${searchParamsString}`
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verifying your account — Echois</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,600;1,400;1,700&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root { --bg: #F5F0E8; --ink: #141414; --ink-secondary: #3A3530; --ink-tertiary: #8A8077; --border: #DDD8CE; --terracotta: #B87333; }
    body { background: var(--bg); color: var(--ink); font-family: 'DM Sans', sans-serif; font-weight: 300; line-height: 1.7; font-size: 16px; min-height: 100vh; display: flex; flex-direction: column; }
    header { border-bottom: 1px solid var(--border); padding: 20px 24px; }
    .wordmark { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: 22px; color: var(--ink); text-decoration: none; letter-spacing: -0.5px; }
    .wordmark span { color: var(--terracotta); }
    main { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 64px 24px; text-align: center; }
    .rule { width: 28px; height: 2px; background: var(--terracotta); margin: 0 auto 32px; }
    h1 { font-family: 'Fraunces', serif; font-style: italic; font-weight: 700; font-size: clamp(32px, 8vw, 52px); color: var(--ink); letter-spacing: -1px; line-height: 1.1; margin-bottom: 16px; max-width: 480px; }
    p { font-size: 15px; color: var(--ink-tertiary); max-width: 380px; margin: 0 auto 40px; line-height: 1.7; }
    .spinner { border: 3px solid var(--border); border-top: 3px solid var(--ink); border-radius: 50%; width: 36px; height: 36px; animation: spin 1s linear infinite; margin: 0 auto 32px; }
    @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    .btn-primary { display: inline-block; background: var(--ink); color: var(--bg); font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase; text-decoration: none; padding: 16px 32px; margin-bottom: 16px; width: 100%; max-width: 320px; }
    .btn-secondary { display: inline-block; background: transparent; color: var(--ink-tertiary); font-family: 'DM Sans', sans-serif; font-size: 13px; letter-spacing: 0.5px; text-decoration: none; padding: 12px 32px; border: 1px solid var(--border); width: 100%; max-width: 320px; }
    .btn-secondary:hover { color: var(--ink); border-color: var(--ink); }
    .actions { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; }
    footer { border-top: 1px solid var(--border); padding: 20px 24px; display: flex; gap: 24px; justify-content: center; font-size: 12px; color: var(--ink-tertiary); }
    footer a { color: var(--ink-tertiary); text-decoration: none; }
    footer a:hover { color: var(--ink); }
  </style>
</head>
<body>
  <header>
    <a href="/" class="wordmark">EchOis<span>.</span></a>
  </header>
  <main>
    <div class="rule"></div>
    <div class="spinner"></div>
    <h1>Confirming your account...</h1>
    <p>We are opening the Echois app to complete your sign-in. If the app doesn't open automatically, tap the button below.</p>
    <div class="actions">
      <a href="${deepLink}" class="btn-primary">Open in Echois</a>
    </div>
  </main>
  <footer>
    <a href="/privacy">Privacy Policy</a>
    <a href="/terms">Terms of Service</a>
  </footer>
  <script>
    // Try to open the app immediately; if it fails, the page stays visible
    setTimeout(function() {
      window.location.href = '${deepLink}';
    }, 500);
  </script>
</body>
</html>`
}

export default {
  async fetch(request) {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/invite/')) {
      const token = url.pathname.replace('/invite/', '')
      return new Response(inviteHTML(token), {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      })
    }

    if (url.pathname === '/auth/callback') {
      return new Response(authCallbackHTML(url.searchParams.toString()), {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      })
    }

    if (url.pathname === '/.well-known/apple-app-site-association') {
      return new Response(AASA, {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      })
    }

    if (url.pathname === '/.well-known/assetlinks.json') {
      return new Response(ASSET_LINKS, {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      })
    }

    if (url.pathname === '/privacy') {
      return new Response(PRIVACY_HTML, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      })
    }

    if (url.pathname === '/terms') {
      return new Response(TERMS_HTML, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      })
    }

    // Pass all other requests through to the origin
    return fetch(request)
  },
}
