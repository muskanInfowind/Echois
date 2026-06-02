import { useState, useEffect } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, TextInput, ScrollView } from 'react-native'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PurchasesPackage } from 'react-native-purchases'
import { useSubscription } from '@/hooks/useSubscription'
import { useAuthStore } from '@/store/auth.store'
import { paymentsService } from '@/services/payments.service'
import { authService } from '@/services/auth.service'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/Button'
import { colors, fonts, spacing, radius } from '@/lib/theme'

const FREE_FEATURES = [
  '10 entries per month',
  '1 photo per entry',
  'Written entries',
  'Join 1 shared journal',
]

const PLUS_FEATURES = [
  'Unlimited entries',
  'Up to 4 attachments (photos, videos, voice)',
  'Up to 2 videos per entry',
  'Voice memos + transcription',
  'Tags & full archive',
  'Create shared journals',
  'Unlimited co-authors',
]

export default function PaywallScreen() {
  const router = useRouter()
  const { purchase } = useSubscription()
  const { user, setSubscription } = useAuthStore()

  const [selectedTab, setSelectedTab] = useState<'free' | 'plus'>('plus')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [monthlyPkg, setMonthlyPkg] = useState<PurchasesPackage | null>(null)
  const [annualPkg, setAnnualPkg] = useState<PurchasesPackage | null>(null)
  const [loadingOfferings, setLoadingOfferings] = useState(true)
  const [offeringsError, setOfferingsError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const [showPromoInput, setShowPromoInput] = useState(false)
  const [promoCode, setPromoCode] = useState('')
  const [isApplyingPromo, setIsApplyingPromo] = useState(false)
  const [promoError, setPromoError] = useState<string | null>(null)
  const [promoSuccess, setPromoSuccess] = useState<string | null>(null)

  useEffect(() => {
    async function loadOfferings() {
      let isBeta = false
      if (user) {
        const { data } = await supabase.from('profiles').select('is_beta_tester').eq('id', user.id).single()
        isBeta = !!(data as any)?.is_beta_tester
      }

      paymentsService.getOfferings()
        .then((offerings) => {
          console.log('[Paywall] Offerings loaded:', JSON.stringify(offerings?.current?.identifier))
          const offering = isBeta && (offerings?.all as any)?.['beta_plus']
            ? (offerings!.all as any)['beta_plus']
            : offerings?.current
          const pkgs = offering?.availablePackages ?? []
          console.log('[Paywall] Available packages:', pkgs.map((p: any) => p.packageType).join(', ') || 'NONE')
          for (const pkg of pkgs) {
            if (pkg.packageType === 'MONTHLY') setMonthlyPkg(pkg)
            if (pkg.packageType === 'ANNUAL') setAnnualPkg(pkg)
          }
          if (pkgs.length === 0) {
            setOfferingsError('No packages available. Check RevenueCat dashboard configuration.')
          }
        })
        .catch((err) => {
          const msg = err?.message || String(err)
          console.error('[Paywall] getOfferings error:', msg)
          setOfferingsError(msg)
        })
        .finally(() => setLoadingOfferings(false))
    }
    loadOfferings()
  }, [user?.id])

  async function applyPromoCode() {
    if (!promoCode.trim()) return
    setIsApplyingPromo(true)
    setPromoError(null)
    try {
      const { data, error } = await supabase.functions.invoke('redeem-promo', {
        body: { code: promoCode.trim() },
      })
      if (error) throw error
      if (!data?.ok) throw new Error(data?.error ?? 'Invalid code')
      setPromoSuccess(`${data.days_granted} days of Plus unlocked!`)
      if (user) {
        await authService.markOnboardingComplete(user.id)
        const sub = await authService.getSubscription(user.id)
        setSubscription(sub)
        const p = await authService.getProfile(user.id)
        if (p) {
          const { setProfile } = useAuthStore.getState()
          setProfile(p)
        }
      }
      setTimeout(() => router.replace('/(app)/feed'), 1500)
    } catch (err: any) {
      setPromoError(err.message ?? 'Invalid code')
    } finally {
      setIsApplyingPromo(false)
    }
  }

  const selectedPkg = billingCycle === 'annual' ? annualPkg : monthlyPkg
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

  async function finishAndGo() {
    if (user) {
      try {
        const p = await authService.markOnboardingComplete(user.id)
        const { setProfile } = useAuthStore.getState()
        setProfile(p)
      } catch (err) {
        console.log('Failed to mark onboarding complete', err)
      }
    }
    router.replace('/(app)/feed')
  }

  async function onContinue() {
    if (selectedTab === 'free') {
      await finishAndGo()
      return
    }
    if (!selectedPkg) {
      await finishAndGo()
      return
    }
    setIsLoading(true)
    try {
      await purchase(selectedPkg)
      await finishAndGo()
    } catch (err: any) {
      // If user cancelled or error occurred, stay on paywall so they can retry or choose free
      console.log('[Paywall] Purchase failed or cancelled:', err?.message)
    } finally {
      setIsLoading(false)
    }
  }

  const features = selectedTab === 'plus' ? PLUS_FEATURES : FREE_FEATURES

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>

          <View style={styles.header}>
            <Text style={styles.title}>Craft your narrative.</Text>
            <Text style={styles.subtitle}>Start free. Upgrade at any time.</Text>
          </View>

          {/* Tab selector */}
          <View style={styles.tabs}>
            {(['free', 'plus'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.tab, selectedTab === t && styles.tabSelected]}
                onPress={() => setSelectedTab(t)}
                activeOpacity={0.7}
              >
                <Text style={[styles.tabLabel, selectedTab === t && styles.tabLabelSelected]}>
                  {t === 'free' ? 'Free' : 'Plus'}
                </Text>
                {t === 'plus' && selectedTab !== 'plus' && (
                  <View style={styles.plusDot} />
                )}
              </TouchableOpacity>
            ))}
          </View>

          {/* Detail card */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <Image source={require('../../../assets/echois_logo_primary_transparent.png')} style={styles.cardLogo} contentFit="contain" />
                <Text style={styles.tierName}>{selectedTab === 'plus' ? 'Plus' : 'Free'}</Text>
              </View>
              {selectedTab === 'plus' && (
                <View style={styles.trialBadge}>
                  <Text style={styles.trialText}>14-day free trial</Text>
                </View>
              )}
            </View>

            {/* Billing toggle — full width, below header */}
            {selectedTab === 'plus' && (
              loadingOfferings ? (
                <ActivityIndicator size="small" color={colors.inkTertiary} />
              ) : offeringsError ? (
                <Text style={styles.offeringsErrorText}>⚠️ {offeringsError}</Text>
              ) : (
                <View style={styles.billingToggle}>
                  <TouchableOpacity
                    style={[styles.billingTab, billingCycle === 'monthly' && styles.billingTabActive]}
                    onPress={() => setBillingCycle('monthly')}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.billingTabLabel, billingCycle === 'monthly' && styles.billingTabLabelActive]}>
                      {monthlyPrice}/mo
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.billingTab, billingCycle === 'annual' && styles.billingTabActive, { flexWrap: 'wrap' }]}
                    onPress={() => setBillingCycle('annual')}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.billingTabLabel, billingCycle === 'annual' && styles.billingTabLabelActive]}>
                      {annualPrice}/yr
                    </Text>
                    {billingCycle !== 'annual' && (
                      <View style={styles.saveBadge}>
                        <Text style={styles.saveLabel}>Save 21%</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              )
            )}
            {selectedTab === 'free' && (
              <View style={styles.priceRow}>
                <Text style={styles.price}>{freePrice}</Text>
                <Text style={styles.period}>/mo</Text>
              </View>
            )}

            <View style={styles.divider} />

            <View style={styles.featureList}>
              {features.map((f) => (
                <View key={f} style={styles.featureRow}>
                  <View style={styles.featureDot} />
                  <Text style={styles.featureText}>{f}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.actions}>
            <Button
              label={selectedTab === 'free' ? 'Start for Free' : 'Start 14-day free trial'}
              onPress={onContinue}
              isLoading={isLoading}
            />
            {selectedTab === 'plus' && (
              <TouchableOpacity onPress={async () => { 
                setSelectedTab('free'); 
                await finishAndGo();
              }}>
                <Text style={styles.skipLabel}>Continue for free</Text>
              </TouchableOpacity>
            )}
            <Text style={styles.legal}>Cancel at any time. No hidden fees.</Text>

            {promoSuccess ? (
              <Text style={styles.promoSuccess}>{promoSuccess}</Text>
            ) : (
              <View style={styles.promoSection}>
                {!showPromoInput ? (
                  <TouchableOpacity onPress={() => setShowPromoInput(true)}>
                    <Text style={styles.promoLink}>Have a promo code?</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.promoRow}>
                    <TextInput
                      style={styles.promoInput}
                      placeholder="Enter code"
                      placeholderTextColor={colors.inkTertiary}
                      value={promoCode}
                      onChangeText={(t) => { setPromoCode(t); setPromoError(null) }}
                      autoCapitalize="characters"
                      autoCorrect={false}
                    />
                    <TouchableOpacity
                      style={styles.promoApplyBtn}
                      onPress={applyPromoCode}
                      disabled={isApplyingPromo}
                      activeOpacity={0.7}
                    >
                      {isApplyingPromo
                        ? <ActivityIndicator size="small" color={colors.bg} />
                        : <Text style={styles.promoApplyLabel}>Apply</Text>}
                    </TouchableOpacity>
                  </View>
                )}
                {promoError && <Text style={styles.promoError}>{promoError}</Text>}
              </View>
            )}
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: spacing.lg,
    justifyContent: 'space-between',
  },
  header: { gap: spacing.xs, alignItems: 'center' },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
  },

  // Tab row
  tabs: {
    flexDirection: 'row',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  tabSelected: { backgroundColor: colors.ink },
  tabLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.inkSecondary,
  },
  tabLabelSelected: { color: colors.surface },
  plusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.terracotta,
  },

  // Detail card
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardLogo: {
    width: 28,
    height: 28,
  },
  tierName: {
    fontFamily: fonts.heading,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  price: {
    fontFamily: fonts.uiBold,
    fontSize: 28,
    color: colors.ink,
  },
  period: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
  },

  // Billing cycle toggle (inside card)
  billingToggle: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    overflow: 'hidden',
    marginTop: 2,
  },
  billingTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  billingTabActive: { backgroundColor: colors.ink },
  billingTabLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  billingTabLabelActive: { color: colors.bg },
  saveBadge: {
    backgroundColor: colors.terracotta,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  saveLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 9,
    color: colors.bg,
    letterSpacing: 0.3,
  },

  trialBadge: {
    backgroundColor: colors.terracotta,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  trialText: {
    fontFamily: fonts.uiBold,
    fontSize: 11,
    color: colors.surface,
    letterSpacing: 0.3,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  featureList: { gap: spacing.sm },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  featureDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.taupe,
  },
  featureText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
    lineHeight: 22,
  },

  actions: { gap: spacing.sm, alignItems: 'center' },
  skipLabel: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.inkSecondary,
  },
  legal: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkTertiary,
    textAlign: 'center',
  },
  promoSection: { alignItems: 'center', gap: 6 },
  promoLink: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
  },
  promoRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'center',
  },
  promoInput: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  promoApplyBtn: {
    backgroundColor: colors.ink,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    minWidth: 64,
    alignItems: 'center',
  },
  promoApplyLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.bg,
  },
  promoError: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.error,
    textAlign: 'center',
  },
  offeringsErrorText: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.error,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  promoSuccess: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.ink,
    textAlign: 'center',
  },
})
