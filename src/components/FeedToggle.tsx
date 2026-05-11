import { Alert, View, Text, StyleSheet, TouchableOpacity } from 'react-native'
import { useRouter } from 'expo-router'
import { useJournalStore, useMemberJournals, useActiveSharedJournal } from '@/store/journal.store'
import { useSubscription } from '@/hooks/useSubscription'
import { colors, fonts } from '@/lib/theme'

export function FeedToggle({ onOurJournalPress, onBeforeModeChange }: { onOurJournalPress?: () => void; onBeforeModeChange?: () => void }) {
  const { feedMode, setFeedMode, setActiveSharedJournalId } = useJournalStore()
  const { isPlus } = useSubscription()
  const memberJournals = useMemberJournals()
  const activeSharedJournal = useActiveSharedJournal()
  const router = useRouter()

  const myActive  = feedMode === 'personal'
  const ourActive = feedMode === 'shared'

  function handleOurJournalPress() {
    // Free users who have been invited to a shared journal can access it.
    // Only block free users who have no memberships (so they can't create one).
    if (!isPlus && memberJournals.length === 0) {
      Alert.alert(
        'Plus Plan',
        'Shared journals are a Plus feature. Upgrade to create and join shared journals.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'See plans', onPress: () => router.push('/(app)/profile/settings/subscription' as any) },
        ]
      )
      return
    }
    if (memberJournals.length === 0) {
      // No shared journals yet — open picker to create one (no mode change yet)
      onOurJournalPress?.()
    } else if (memberJournals.length === 1 && !ourActive) {
      // One journal, not yet active — switch directly; hide list before mode changes
      onBeforeModeChange?.()
      setActiveSharedJournalId(memberJournals[0].id)
      setFeedMode('shared')
    } else {
      // Already active or multiple journals — open picker (no immediate mode change)
      onOurJournalPress?.()
    }
  }

  const ourLabel = ourActive && activeSharedJournal
    ? activeSharedJournal.name
    : 'Our journal'

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.tab, myActive && styles.tabActive]}
        onPress={() => { if (!myActive) onBeforeModeChange?.(); setFeedMode('personal') }}
        activeOpacity={0.7}
        accessibilityRole="tab"
        accessibilityLabel="My journal"
        accessibilityState={{ selected: myActive }}
      >
        <Text style={[styles.label, myActive ? styles.labelActive : styles.labelInactive]}>
          My journal
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.tab, ourActive && styles.tabActive]}
        onPress={handleOurJournalPress}
        activeOpacity={0.7}
        accessibilityRole="tab"
        accessibilityLabel={ourActive && activeSharedJournal ? activeSharedJournal.name : 'Our journal'}
        accessibilityHint={isPlus ? 'Switch to shared journal' : 'Requires Plus plan'}
        accessibilityState={{ selected: ourActive }}
      >
        <Text style={[styles.label, ourActive ? styles.labelActive : styles.labelInactive]}>
          {ourLabel} {'▾'}
        </Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(26,26,22,0.08)',
  },
  tab: {
    paddingTop: 9,
    paddingBottom: 8,
    borderTopWidth: 2,
    borderTopColor: 'transparent',
  },
  tabActive: {
    borderTopColor: colors.ink,
  },
  label: {
    fontFamily: fonts.ui,
    fontSize: 9,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  labelActive: { color: colors.ink },
  labelInactive: { color: colors.inkTertiary },
})
