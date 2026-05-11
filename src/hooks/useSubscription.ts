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
        if (info.entitlements.active['plus']) {
          setSubscription(makePlusSub(user.id, currentSub))
        }
      })
      .catch(() => {})
  }, [user?.id])

  async function purchase(pkg: PurchasesPackage) {
    const { customerInfo } = await paymentsService.purchase(pkg)
    const rcIsPlus = !!customerInfo.entitlements.active['plus']

    if (rcIsPlus) {
      // RC confirmed purchase — update local state immediately.
      // Don't refetch from DB: the webhook can take 30s+ and would revert this.
      setSubscription(makePlusSub(user?.id ?? '', currentSub))
      return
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
    const rcIsPlus = !!customerInfo.entitlements.active['plus']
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
