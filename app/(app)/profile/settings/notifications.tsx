import { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, Switch, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useAuthStore, useProfile } from '@/store/auth.store'
import { authService } from '@/services/auth.service'
import { notificationScheduler } from '@/services/notificationScheduler'
import { colors, fonts, spacing } from '@/lib/theme'

type ReminderFreq = 'none' | 'daily' | 'weekly'

const FREQ_OPTIONS: { value: ReminderFreq; label: string; description: string }[] = [
  { value: 'none', label: 'Off', description: 'No reminders.' },
  { value: 'daily', label: 'Daily', description: 'A gentle nudge each day.' },
  { value: 'weekly', label: 'Weekly', description: 'Once a week on Sunday.' },
]

export default function NotificationsScreen() {
  const router = useRouter()
  const { user, setProfile } = useAuthStore()
  const profile = useProfile()

  const [reminderFreq, setReminderFreq] = useState<ReminderFreq>(
    (profile?.reminder_freq as ReminderFreq) ?? 'none'
  )
  const [sharingUpdates, setSharingUpdates] = useState(
    (profile as any)?.notify_sharing_updates ?? false
  )
  const [onThisDay, setOnThisDay] = useState(
    (profile as any)?.notify_on_this_day ?? false
  )
  const [notifyComments, setNotifyComments] = useState(
    profile?.notify_comments ?? true
  )

  useEffect(() => {
    if (profile) {
      setReminderFreq((profile.reminder_freq as ReminderFreq) ?? 'none')
      setSharingUpdates((profile as any).notify_sharing_updates ?? false)
      setOnThisDay((profile as any).notify_on_this_day ?? false)
      setNotifyComments(profile.notify_comments ?? true)
    }
  }, [profile])

  async function updateFreq(freq: ReminderFreq) {
    setReminderFreq(freq)
    if (!user) return
    try {
      const updated = await authService.updateProfile(user.id, {
        reminder_freq: freq === 'none' ? null : freq,
      })
      setProfile(updated)
    } catch {
      Alert.alert('Error', 'Could not save notification settings.')
      setReminderFreq((profile?.reminder_freq as ReminderFreq) ?? 'none')
      return
    }
    // Schedule after DB save — failure here is non-fatal, preference is already saved
    notificationScheduler.scheduleReminders(freq).catch(() => {})
  }

  async function updateToggle(
    field: 'notify_sharing_updates' | 'notify_on_this_day' | 'notify_comments',
    value: boolean
  ) {
    if (!user) return
    try {
      const updated = await authService.updateProfile(user.id, { [field]: value } as any)
      setProfile(updated)
    } catch {
      if (field === 'notify_sharing_updates') setSharingUpdates(!value)
      else if (field === 'notify_on_this_day') setOnThisDay(!value)
      else setNotifyComments(!value)
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Nav */}
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Notifications</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.content}>

        {/* Documenting reminders */}
        <View style={styles.section}>
          <Text style={styles.label}>Documenting Reminders</Text>
          <View style={styles.listCard}>
            {FREQ_OPTIONS.map((opt, i) => (
              <TouchableOpacity
                key={opt.value}
                style={[styles.freqRow, i < FREQ_OPTIONS.length - 1 && styles.rowBorder]}
                onPress={() => updateFreq(opt.value)}
                activeOpacity={0.7}
              >
                <View style={styles.freqInfo}>
                  <Text style={styles.freqLabel}>{opt.label}</Text>
                  <Text style={styles.freqDesc}>{opt.description}</Text>
                </View>
                {reminderFreq === opt.value && (
                  <Ionicons name="checkmark" size={20} color={colors.ink} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Other notifications */}
        <View style={styles.section}>
          <Text style={styles.label}>Other</Text>
          <View style={styles.listCard}>
            <View style={[styles.toggleRow, styles.rowBorder]}>
              <View style={styles.toggleInfo}>
                <Text style={styles.toggleLabel}>Reflections</Text>
                <Text style={styles.toggleDesc}>When someone adds a reflection to your entries.</Text>
              </View>
              <Switch
                value={notifyComments}
                onValueChange={(v) => { setNotifyComments(v); updateToggle('notify_comments', v) }}
                trackColor={{ true: colors.ink, false: colors.border }}
                thumbColor={colors.bg}
              />
            </View>
            <View style={[styles.toggleRow, styles.rowBorder]}>
              <View style={styles.toggleInfo}>
                <Text style={styles.toggleLabel}>Shared Journal Updates</Text>
                <Text style={styles.toggleDesc}>When someone adds a new entry to a shared journal.</Text>
              </View>
              <Switch
                value={sharingUpdates}
                onValueChange={(v) => { setSharingUpdates(v); updateToggle('notify_sharing_updates', v) }}
                trackColor={{ true: colors.ink, false: colors.border }}
                thumbColor={colors.bg}
              />
            </View>
            <View style={styles.toggleRow}>
              <View style={styles.toggleInfo}>
                <Text style={styles.toggleLabel}>On This Day</Text>
                <Text style={styles.toggleDesc}>A memory from this date last year.</Text>
              </View>
              <Switch
                value={onThisDay}
                onValueChange={(v) => { setOnThisDay(v); updateToggle('notify_on_this_day', v) }}
                trackColor={{ true: colors.ink, false: colors.border }}
                thumbColor={colors.bg}
              />
            </View>
          </View>
        </View>

        <Text style={styles.footer}>
          Push notifications must be enabled in your device's Settings app.
        </Text>

      </View>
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

  content: { padding: spacing.md, gap: 28 },

  section: { gap: 8 },
  label: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },
  listCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },

  freqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  freqInfo: { flex: 1, gap: 2 },
  freqLabel: { fontFamily: fonts.uiBold, fontSize: 15, color: colors.ink },
  freqDesc: { fontFamily: fonts.body, fontSize: 13, color: colors.inkTertiary },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  toggleInfo: { flex: 1, gap: 2 },
  toggleLabel: { fontFamily: fonts.uiBold, fontSize: 15, color: colors.ink },
  toggleDesc: { fontFamily: fonts.body, fontSize: 13, color: colors.inkTertiary },

  footer: {
    fontFamily: fonts.meta,
    fontSize: 13,
    color: colors.inkTertiary,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
})
