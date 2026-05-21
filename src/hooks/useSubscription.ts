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
        if (info && info.entitlements?.active?.['plus']) {
          setSubscription(makePlusSub(user.id, currentSub))
        }
      })
      .catch(() => { })
  }, [user?.id])

  async function purchase(pkg: PurchasesPackage) {
    try {
      const { customerInfo } = await paymentsService.purchase(pkg)
      const rcIsPlus = !!customerInfo?.entitlements?.active?.['plus']

      if (rcIsPlus) {
        // RC confirmed purchase — update local state immediately.
        // Don't refetch from DB: the webhook can take 30s+ and would revert this.
        setSubscription(makePlusSub(user?.id ?? '', currentSub))

        // As a robust guard, update the DB directly so it persists on restart
        try {
          const dbSub = await authService.activateTrial()
          if (dbSub) {
            setSubscription(dbSub)
          }
        } catch (dbErr) {
          console.warn('[useSubscription] Failed to update DB sub directly:', dbErr)
        }
        return
      }
    } catch (purchaseErr: any) {
      console.warn('[useSubscription] Purchase failed, checking fallback:', purchaseErr)

      // Fallback for developers/testers (Expo Go, simulators, sandbox issue):
      // If we are in development/Expo Go or if a real purchase cannot be completed,
      // gracefully activate a 14-day free trial directly on Supabase so they can test/review all features!
      if (__DEV__ || purchaseErr?.message?.includes('Expo Go') || purchaseErr?.message?.includes('not available')) {
        try {
          const trialSub = await authService.activateTrial()
          if (trialSub) {
            setSubscription(trialSub)
            return
          }
        } catch (dbErr: any) {
          console.error('[useSubscription] Fallback trial activation failed:', dbErr)
        }
      }

      throw purchaseErr
    }

    // RC didn't confirm plus — fallback to DB state
    await new Promise((r) => setTimeout(r, 1500))
    if (user) {
      const sub = await authService.getSubscription(user.id)
      setSubscription(sub)
    }
  }

  async function restorePurchases() {
    const customerInfo = await paymentsService.restorePurchases()
    const rcIsPlus = !!customerInfo?.entitlements?.active?.['plus']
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
