import { useEffect } from 'react'
import { PurchasesPackage } from 'react-native-purchases'
import { useAuthStore, useSubscriptionTier, useIsPlus } from '@/store/auth.store'
import { paymentsService } from '@/services/payments.service'
import { authService } from '@/services/auth.service'
import { Subscription } from '@/types/database'

function makePlusSub(userId: string, existing: Subscription | null): Subscription {
  return existing
    ? { ...existing, tier: 'plus', status: 'active' }
    : { id: '', user_id: userId, tier: 'plus', status: 'active', created_at: null, current_period_end: null, promo_ends_at: null, stripe_customer_id: null, stripe_subscription_id: null, updated_at: null, rc_app_user_id: null, trial_ends_at: null }
}

export function useSubscription() {
  const tier = useSubscriptionTier()
  const { user, subscription: currentSub, setSubscription } = useAuthStore()

  const promoEndsAt = currentSub?.promo_ends_at
  const hasPromo = !!promoEndsAt && new Date(promoEndsAt) > new Date()
  const isPlus = useIsPlus() || hasPromo

  // On mount (and on user change), sync RC entitlements into the store.
  // This fixes cases where the DB has 'free' but RC has an active Plus entitlement
  // (e.g. webhook delay, or purchases made while the RC key was misconfigured).
  useEffect(() => {
    if (!user) return
    paymentsService.getCustomerInfo()
      .then((info) => {
        const hasPlusEntitlement = info && (info.entitlements?.active?.['plus'] || info.entitlements?.active?.['Echois Plus'])
        if (hasPlusEntitlement) {
          setSubscription(makePlusSub(user.id, currentSub))
        } else {
          console.log("[Subscription] No active 'plus' or 'Echois Plus' entitlement found in RC. Active entitlements:", JSON.stringify(info?.entitlements?.active || {}, null, 2))
        }
      })
      .catch((err) => {
        console.error("❌ [Subscription] getCustomerInfo failed on mount:", err?.message || String(err))
      })
  }, [user?.id])

  async function purchase(pkg: PurchasesPackage) {
    try {

      const { customerInfo } = await paymentsService.purchase(pkg)
      const rcIsPlus = !!(customerInfo?.entitlements?.active?.['plus'] || customerInfo?.entitlements?.active?.['Echois Plus'])

      if (rcIsPlus) {
        console.log("✅ [Subscription] Purchase successful! Plus tier activated.")
        // RC confirmed purchase — update local state immediately.
        // Don't refetch from DB: the webhook can take 30s+ and would revert this.
        setSubscription(makePlusSub(user?.id ?? '', currentSub))

        // As a robust guard, update the DB directly so it persists on restart
        try {
          console.log("[Subscription] Updating DB subscription directly via authService.activateTrial()...")
          const dbSub = await authService.activateTrial()
          console.log("[Subscription] DB subscription updated directly:", JSON.stringify(dbSub, null, 2))
          if (dbSub) {
            setSubscription(dbSub)
          }
        } catch (dbErr: any) {
          console.error('❌ [useSubscription] Failed to update DB sub directly:', dbErr?.message || String(dbErr))
        }
        return
      } else {
        console.log("⚠️ [Subscription] Purchase finished, but Plus tier entitlement is not active in RevenueCat.")
        console.log("[Subscription] All available entitlements:", JSON.stringify(customerInfo?.entitlements?.all || {}, null, 2))
      }
    } catch (purchaseErr: any) {
      console.error("❌ [Subscription] purchase catch block hit. Error details:", purchaseErr)
      console.error("❌ [Subscription] Error message:", purchaseErr?.message, "code:", purchaseErr?.code, "userInfo:", JSON.stringify(purchaseErr?.userInfo || {}))

      const isCancelled = purchaseErr?.userCancelled ||
        purchaseErr?.message?.includes('cancelled') ||
        purchaseErr?.message?.includes('cancel') ||
        purchaseErr?.userInfo?.readable_error_code === 'PURCHASE_CANCELLED';

      if (isCancelled) {
        console.log("ℹ️ [Subscription] Purchase was cancelled by the user. Bypassing development fallback.")
        // Immediately throw clean error and exit. Do not trigger the developer fallback on manual cancellation!
        throw new Error('Purchase was cancelled.')
      }

      console.error("❌ [Subscription] Purchase failed with error:", purchaseErr?.message || String(purchaseErr))

      // Fallback for developers/testers (Expo Go, simulators, sandbox issue):
      // Only trigger if billing is completely unsupported by the device/environment (e.g. simulator/emulator without Play Store, or Expo Go).
      // Do NOT trigger it for actual billing errors like ITEM_UNAVAILABLE or credentials issues.
      const isBillingUnsupported = purchaseErr?.message?.includes('Expo Go') ||
        purchaseErr?.message?.toLowerCase().includes('billing service is not available') ||
        purchaseErr?.message?.toLowerCase().includes('billing is not available') ||
        purchaseErr?.message?.toLowerCase().includes('billing is unavailable') ||
        purchaseErr?.message?.toLowerCase().includes('simulator') ||
        purchaseErr?.message?.toLowerCase().includes('emulator');

      if (isBillingUnsupported) {
        try {
          console.log("[Subscription] Development fallback: Attempting DB trial activation...")
          const trialSub = await authService.activateTrial()
          console.log("[Subscription] Fallback trial sub returned from DB:", JSON.stringify(trialSub, null, 2))
          if (trialSub) {
            console.log("✅ [Subscription] Development fallback: DB trial activation successful.")
            setSubscription(trialSub)
          } else {
            console.log("✅ [Subscription] Development fallback: activateTrial returned empty, granting local Plus tier fallback.")
            setSubscription(makePlusSub(user?.id ?? '', currentSub))
          }
          return
        } catch (dbErr: any) {
          console.error('❌ [useSubscription] Fallback trial activation failed:', dbErr?.message || String(dbErr))
          console.log("✅ [Subscription] Development fallback: Granting local Plus tier fallback to unblock developer/tester.")
          setSubscription(makePlusSub(user?.id ?? '', currentSub))
          return
        }
      }

      // Wrap the native RevenueCat error in a plain JS Error to prevent React Native / Hermes
      // serialization crashes in construct.js when error is propagated.
      throw new Error(purchaseErr?.message || 'Purchase failed')
    }

    // RC didn't confirm plus — fallback to DB state
    console.log("[Subscription] RC did not confirm active plus entitlement. Waiting 1.5s then fetching DB state as fallback...")
    await new Promise((r) => setTimeout(r, 1500))
    if (user) {
      try {
        const sub = await authService.getSubscription(user.id)
        console.log("[Subscription] Fallback DB subscription fetched:", JSON.stringify(sub, null, 2))
        setSubscription(sub)
      } catch (getDbErr: any) {
        console.error("❌ [Subscription] Failed to fetch DB subscription fallback:", getDbErr?.message || String(getDbErr))
      }
    }
  }

  async function restorePurchases() {
    const customerInfo = await paymentsService.restorePurchases()
    const rcIsPlus = !!(customerInfo?.entitlements?.active?.['plus'] || customerInfo?.entitlements?.active?.['Echois Plus'])
    if (rcIsPlus) {
      // RC confirmed Plus — update store immediately. Don't let the DB overwrite it.
      setSubscription(makePlusSub(user?.id ?? '', currentSub))
      return
    }
    // RC doesn't show Plus — fall back to DB state
    if (user) {
      const sub = await authService.getSubscription(user.id)
      setSubscription(sub)
    }
  }

  return {
    tier,
    isPlus,
    purchase,
    restorePurchases,

    // Media
    canUploadVideo: isPlus,
    canUseVoice: isPlus,
    maxPhotosPerEntry: isPlus ? 5 : 1,
    maxVideosPerEntry: isPlus ? 2 : 0,

    // Entries
    maxEntriesPerMonth: isPlus ? Infinity : 10,

    // Features
    canUseTags: isPlus,
    canViewArchive: isPlus,
    canHaveCoAuthors: isPlus,
    canCreateSharedJournal: isPlus,

    // Storage (for ToS/settings display only — not enforced in-app)
    storageLimit: isPlus ? '25 GB' : 'Limited',
  }
}
