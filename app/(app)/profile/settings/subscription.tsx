import { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Linking, Platform, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { PurchasesPackage } from 'react-native-purchases'
import { useSubscription } from '@/hooks/useSubscription'
import { paymentsService } from '@/services/payments.service'
import { colors, fonts, spacing } from '@/lib/theme'

const PLUS_FEATURES = [
  'Unlimited entries',
  'Voice memory recordings',
  'Up to 5 photos per entry',
  'Up to 2 videos per entry',
  'Tags & organization',
  'The Shelf archive view',
  'Shared journals with unlimited co-authors',
]

export default function SubscriptionScreen() {
  const router = useRouter()
  const { tier, isPlus, purchase, restorePurchases } = useSubscription()

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [monthlyPkg, setMonthlyPkg] = useState<PurchasesPackage | null>(null)
  const [annualPkg, setAnnualPkg] = useState<PurchasesPackage | null>(null)
  const [loadingOfferings, setLoadingOfferings] = useState(true)
  const [purchasing, setPurchasing] = useState(false)
  const [restoring, setRestoring] = useState(false)

  useEffect(() => {
    paymentsService.getOfferings()
      .then((offerings) => {
        const pkgs = offerings?.current?.availablePackages ?? []
        for (const pkg of pkgs) {
          if (pkg.packageType === 'MONTHLY') setMonthlyPkg(pkg)
          if (pkg.packageType === 'ANNUAL') setAnnualPkg(pkg)
        }
      })
      .catch(() => { })
      .finally(() => setLoadingOfferings(false))
  }, [])

  const selectedPkg = billingCycle === 'annual' ? annualPkg : monthlyPkg

  async function handleUpgrade() {
    if (!selectedPkg) {
      Alert.alert('Unavailable', 'Subscriptions are not available at this time. Please try again later.')
      return
    }
    setPurchasing(true)
    try {
      await purchase(selectedPkg)
    } catch (err: any) {
      const msg = (err?.message ?? '').toLowerCase()
      const userCancelled = msg.includes('cancel') || err?.userInfo?.readable_error_code === 'PURCHASE_CANCELLED'
      if (!userCancelled) {
        Alert.alert('Purchase failed', err?.message ?? 'Please try again.')
      } else {
        console.log("[SubscriptionScreen] User cancelled the purchase flow.")
      }
    } finally {
      setPurchasing(false)
    }
  }

  async function handleRestore() {
    setRestoring(true)
    try {
      await restorePurchases()
      Alert.alert('Restored', 'Your purchases have been restored.')
    } catch (err: any) {
      Alert.alert('Restore failed', err?.message ?? 'Please try again.')
    } finally {
      setRestoring(false)
    }
  }

  function manageSubscription() {
    const url = Platform.OS === 'android'
      ? 'https://play.google.com/store/account/subscriptions'
      : 'itms-apps://apps.apple.com/account/subscriptions'
    Linking.openURL(url).catch(() => { })
  }

  const monthlyPrice = monthlyPkg?.product?.priceString ?? '$7.99'
  const annualPrice = annualPkg?.product?.priceString ?? '$74.99'

  const getFreePrice = () => {
    const priceStr = monthlyPkg?.product?.priceString || annualPkg?.product?.priceString;
    if (!priceStr) return '$0';
    
    const match = priceStr.match(/^([^\d]*)[\d.,\s]+([^\d]*)$/);
    if (match) {
      const prefix = match[1].trim();
      const suffix = match[2].trim();
      if (prefix) return `${prefix}0`;
      if (suffix) return `0 ${suffix}`;
    }
    return '$0';
  };
  const freePrice = getFreePrice();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Nav */}
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Subscription</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {isPlus ? (
          /* ── Current subscriber ── */
          <View style={styles.currentPlan}>
            <View style={styles.planBadge}>
              <Ionicons name="star" size={18} color={colors.terracotta} />
              <Text style={styles.planBadgeLabel}>Echois Plus</Text>
            </View>

            <Text style={styles.currentHeading}>You're on Plus.</Text>
            <Text style={styles.currentSub}>All Plus features are unlocked and ready.</Text>

            <View style={styles.featureList}>
              {PLUS_FEATURES.map((f) => (
                <View key={f} style={styles.featureRow}>
                  <Ionicons name="checkmark" size={16} color={colors.terracotta} />
                  <Text style={styles.featureText}>{f}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity style={styles.manageButton} onPress={manageSubscription} activeOpacity={0.8}>
              <Text style={styles.manageButtonLabel}>
                {Platform.OS === 'ios' ? 'Manage on App Store' : 'Manage on Google Play'}
              </Text>
              <Ionicons name="open-outline" size={14} color={colors.inkSecondary} />
            </TouchableOpacity>
          </View>
        ) : (
          /* ── Free tier — upgrade ── */
          <>
            <View style={styles.upgradeHeader}>
              <Text style={styles.upgradeHeading}>Your plan</Text>
              <Text style={styles.upgradeSub}>Upgrade anytime to unlock more.</Text>
            </View>

            {/* Current free plan */}
            <View style={styles.currentFreeCard}>
              <View style={styles.currentFreeBadge}>
                <Text style={styles.currentFreeLabel}>Current plan</Text>
              </View>
              <Text style={styles.currentFreeTier}>Free</Text>
              <Text style={styles.currentFreePrice}>{freePrice}<Text style={styles.cardPer}>/mo</Text></Text>
              <View style={styles.cardFeatures}>
                {['10 entries per month', '1 photo per entry', 'Written entries only'].map((f) => (
                  <View key={f} style={styles.featureRow}>
                    <Ionicons name="checkmark" size={14} color={colors.inkTertiary} />
                    <Text style={styles.featureTextCard}>{f}</Text>
                  </View>
                ))}
              </View>
            </View>

            <Text style={styles.upgradeLabel}>Upgrade to Plus</Text>

            {/* Billing cycle toggle */}
            <View style={styles.billingToggle}>
              <TouchableOpacity
                style={[styles.billingTab, billingCycle === 'monthly' && styles.billingTabActive]}
                onPress={() => setBillingCycle('monthly')}
                activeOpacity={0.7}
              >
                <Text style={[styles.billingTabLabel, billingCycle === 'monthly' && styles.billingTabLabelActive]}>
                  Monthly
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.billingTab, billingCycle === 'annual' && styles.billingTabActive]}
                onPress={() => setBillingCycle('annual')}
                activeOpacity={0.7}
              >
                <Text style={[styles.billingTabLabel, billingCycle === 'annual' && styles.billingTabLabelActive]}>
                  Annual
                </Text>
                <View style={styles.saveBadge}>
                  <Text style={styles.saveLabel}>Save 21%</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Plus card */}
            <TouchableOpacity
              style={[styles.card, (purchasing || loadingOfferings || !selectedPkg) && { opacity: 0.7 }]}
              onPress={handleUpgrade}
              disabled={purchasing || loadingOfferings || !selectedPkg}
              activeOpacity={0.92}
            >
              <View style={styles.trialBadge}>
                <Text style={styles.trialLabel}>14-day free trial included</Text>
              </View>
              <Text style={styles.cardTier}>Plus</Text>
              {loadingOfferings ? (
                <ActivityIndicator size="small" color={colors.inkTertiary} style={{ marginVertical: 8 }} />
              ) : (
                <Text style={styles.cardPrice}>
                  {billingCycle === 'annual' ? annualPrice : monthlyPrice}
                  <Text style={styles.cardPer}>{billingCycle === 'annual' ? '/yr' : '/mo'}</Text>
                </Text>
              )}
              <View style={styles.cardFeatures}>
                {PLUS_FEATURES.map((f) => (
                  <View key={f} style={styles.featureRow}>
                    <Ionicons name="checkmark" size={14} color={colors.ink} />
                    <Text style={styles.featureTextCard}>{f}</Text>
                  </View>
                ))}
              </View>
              <View
                style={[styles.upgradeBtn, (purchasing || loadingOfferings || !selectedPkg) && styles.upgradeBtnDisabled]}
              >
                {purchasing
                  ? <ActivityIndicator size="small" color={colors.bg} />
                  : <Text style={styles.upgradeBtnLabel}>Upgrade to Plus</Text>
                }
              </View>
            </TouchableOpacity>

            <Text style={styles.legal}>
              Free trial available for first-time subscribers. Subscriptions auto-renew. Cancel anytime in{' '}
              {Platform.OS === 'ios' ? 'App Store' : 'Google Play'} settings.
            </Text>

            <TouchableOpacity onPress={handleRestore} disabled={restoring} style={styles.restoreBtn}>
              <Text style={styles.restoreLabel}>
                {restoring ? 'Restoring…' : 'Restore purchases'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    height: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  navTitle: {
    fontFamily: fonts.subheading,
    fontSize: 16,
    color: colors.ink,
  },

  content: { padding: spacing.md, gap: 20, paddingBottom: 56 },

  // Current subscriber
  currentPlan: { gap: 16, alignItems: 'flex-start' },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  planBadgeLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.terracotta,
  },
  currentHeading: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  currentSub: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
    lineHeight: 22,
  },
  featureList: { gap: 10, width: '100%' },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  featureText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  featureTextCard: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkSecondary,
    flex: 1,
  },
  manageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  manageButtonLabel: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: colors.inkSecondary,
  },

  // Free tier
  upgradeHeader: { gap: 6 },
  upgradeHeading: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  upgradeSub: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.inkSecondary,
  },
  currentFreeCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.ink,
    padding: 20,
    gap: 12,
  },
  currentFreeBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.ink,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  currentFreeLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 11,
    color: colors.bg,
    letterSpacing: 0.5,
  },
  currentFreeTier: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  currentFreePrice: {
    fontFamily: fonts.display,
    fontSize: 36,
    color: colors.ink,
    letterSpacing: -1,
  },
  upgradeLabel: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
    marginTop: 4,
  },

  // Billing toggle
  billingToggle: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  billingTab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  billingTabActive: { backgroundColor: colors.ink },
  billingTabLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.inkSecondary,
  },
  billingTabLabelActive: { color: colors.bg },
  saveBadge: {
    backgroundColor: colors.terracotta,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  saveLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 10,
    color: colors.bg,
    letterSpacing: 0.3,
  },

  // Plus card
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 20,
    gap: 12,
  },
  trialBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.terracotta,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  trialLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 11,
    color: colors.bg,
    letterSpacing: 0.5,
  },
  cardTier: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  cardPrice: {
    fontFamily: fonts.display,
    fontSize: 36,
    color: colors.ink,
    letterSpacing: -1,
  },
  cardPer: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.inkTertiary,
    letterSpacing: 0,
  },
  cardFeatures: { gap: 8 },
  upgradeBtn: {
    backgroundColor: colors.terracotta,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  upgradeBtnDisabled: { opacity: 0.5 },
  upgradeBtnLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.bg,
  },
  legal: {
    fontFamily: fonts.meta,
    fontSize: 12,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 18,
  },
  restoreBtn: { alignItems: 'center', paddingVertical: 4 },
  restoreLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkSecondary,
  },
})
