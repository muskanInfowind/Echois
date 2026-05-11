# Known Issues

---

## 🚨 HIGH PRIORITY — Must Fix Before Public Launch

### RevenueCat Purchase Not Reflecting in App

**Symptom:** User completes a Plus subscription (free trial, monthly, or annual) — purchase succeeds and Apple confirms it — but the app still shows Free tier. Paywalls continue to block Plus features. Workaround: manually update `subscriptions.tier` in Supabase dashboard.

**Root cause:** Not yet investigated. Likely one of:
1. RevenueCat webhook (`revenuecat-webhook` Edge Function) not receiving or processing the `INITIAL_PURCHASE` event
2. `useSubscription()` hook not re-fetching after purchase completes — RC entitlement updates but local state is stale
3. RC customer info not syncing to the app after purchase (missing `getCustomerInfo()` call post-purchase)

**Approaches tried:** None yet.

**Where to start:**
- Check Edge Function logs in Supabase dashboard for `revenuecat-webhook` around the time of a test purchase
- Verify the RC webhook URL is correctly configured in RevenueCat dashboard under Project Settings → Webhooks
- Check if `getCustomerInfo()` is called after purchase completes in the paywall flow

---

## Accepted Issues — Do Not Re-Attempt Without a New Approach

---

## Feed Layout Hop + Empty State Flash

**Symptom:** When switching between "My journal" and "Our journal" in the feed, there's a visible jump in the list layout. Also: "Your story begins here" empty state briefly flashes before data loads.

**Root cause:** React Native JS→native bridge latency. Even with atomic Zustand state updates, the native layer may paint data and overlay changes in separate frames. This can't be fully eliminated from JS.

**Approaches tried (all failed):**
1. FlashList `key` remount — caused its own jump from mount/unmount
2. During-render `setIsTransitioning` — React discards but RN still hops
3. Absolute-positioned FeedSkeleton overlay — hop still visible underneath
4. `feedLoading` in Zustand store, atomic with mode change — bridge latency persists
5. `scrollToOffset(0)` in useEffect — no effect on hop
6. `opacity: 0` via inline style on View — bridge latency persists
7. react-native-reanimated `useSharedValue` + `useAnimatedStyle` with `onBeforeModeChange` callback — UI-thread opacity still doesn't beat React's re-render arriving at native

**Status:** Accepted. Do not retry unless a native module approach is available (e.g., moving the list entirely outside the React tree).

