import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors, fonts, spacing } from '@/lib/theme'
import { entriesService } from '@/services/entries.service'
import { useJournalStore, useMemberJournals } from '@/store/journal.store'
import { useAuthStore } from '@/store/auth.store'

type Destination = 'myjournal' | 'ours' | 'feed'

type Props = {
  entryId: string
  onPublished: (dest: 'feed' | 'social') => void
  onKeepAsDraft: () => void
}

export function DraftPublishBar({ entryId, onPublished, onKeepAsDraft }: Props) {
  const [selected, setSelected] = useState<Destination>('myjournal')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [selectedJournalId, setSelectedJournalId] = useState<string | null>(null)
  const [isPublishing, setIsPublishing] = useState(false)

  const memberJournals = useMemberJournals()
  const { removeDraft, setFeedMode, setActiveSharedJournalId } = useJournalStore()
  const { user } = useAuthStore()

  useEffect(() => {
    setSelected('myjournal')
    setDropdownOpen(false)
    setSelectedJournalId(null)
  }, [entryId])

  async function handlePublish() {
    if (isPublishing) return
    if (selected === 'ours' && !selectedJournalId) {
      Alert.alert('Select a journal', 'Please choose which journal to publish to.')
      return
    }

    if (selected === 'feed') {
      Alert.alert(
        'Publish to Feed?',
        'This will share the entry with all your connections.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Publish', onPress: () => doPublish() },
        ]
      )
      return
    }

    doPublish()
  }

  async function doPublish() {
    if (isPublishing) return
    setIsPublishing(true)
    try {
      const scope = selected === 'feed' ? 'extended' : selected === 'ours' ? 'family' : 'private'
      await entriesService.publishDraft(entryId, scope)

      if (selected === 'ours' && selectedJournalId) {
        await entriesService.shareToJournals(entryId, [selectedJournalId])
        // Notify all other journal members of the new entry
        if (user) {
          entriesService.notifyNewEntry(selectedJournalId, user.id, null, entryId)
        }
      }

      removeDraft(entryId)

      if (selected === 'myjournal') {
        setFeedMode('personal')
        onPublished('feed')
      } else if (selected === 'ours') {
        setFeedMode('shared')
        if (selectedJournalId) setActiveSharedJournalId(selectedJournalId)
        onPublished('feed')
      } else {
        onPublished('social')
      }
    } catch (err: any) {
      Alert.alert('Could not publish', err?.message ?? 'Please try again.')
    } finally {
      setIsPublishing(false)
    }
  }

  const publishLabel =
    selected === 'myjournal' ? 'Publish to My Journal'
      : selected === 'ours' ? 'Publish to Ours'
        : 'Publish to Feed'

  const selectedJournal = memberJournals.find((j) => j.id === selectedJournalId)

  return (
    <View style={styles.container}>
      {/* Segmented toggle */}
      <View style={styles.segControl}>
        {(['myjournal', 'ours', 'feed'] as Destination[]).map((dest) => {
          if (dest === 'ours' && memberJournals.length === 0) return null
          const label = dest === 'myjournal' ? 'My Journal' : dest === 'ours' ? 'Ours' : 'Feed'
          const isActive = selected === dest
          return (
            <TouchableOpacity
              key={dest}
              style={[styles.segBtn, isActive && styles.segBtnActive]}
              onPress={() => {
                setSelected(dest)
                setDropdownOpen(false)
              }}
              activeOpacity={0.7}
            >
              <Text style={[styles.segBtnLabel, isActive && styles.segBtnLabelActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          )
        })}
      </View>

      {/* Journal dropdown — shown when Ours is selected */}
      {selected === 'ours' && memberJournals.length > 0 && (
        <View style={styles.dropdownWrap}>
          <TouchableOpacity
            style={styles.dropdownTrigger}
            onPress={() => setDropdownOpen((v) => !v)}
            activeOpacity={0.8}
          >
            <Text style={[styles.dropdownTriggerText, !selectedJournal && { color: colors.inkTertiary }]}>
              {selectedJournal ? selectedJournal.name : 'Select a journal…'}
            </Text>
            <Ionicons
              name={dropdownOpen ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={colors.inkTertiary}
            />
          </TouchableOpacity>

          {dropdownOpen && memberJournals.map((j) => (
            <TouchableOpacity
              key={j.id}
              style={[styles.dropdownOption, selectedJournalId === j.id && styles.dropdownOptionSelected]}
              onPress={() => { setSelectedJournalId(j.id); setDropdownOpen(false) }}
              activeOpacity={0.7}
            >
              <Text style={[styles.dropdownOptionText, selectedJournalId === j.id && styles.dropdownOptionTextSelected]}>
                {j.name}
              </Text>
              {selectedJournalId === j.id && (
                <Ionicons name="checkmark" size={16} color={colors.ink} />
              )}
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Publish button */}
      <TouchableOpacity
        style={[styles.publishBtn, isPublishing && styles.publishBtnDisabled]}
        onPress={handlePublish}
        disabled={isPublishing}
        activeOpacity={0.85}
      >
        {isPublishing ? (
          <ActivityIndicator size="small" color={colors.bg} />
        ) : (
          <Text style={styles.publishBtnLabel}>{publishLabel}</Text>
        )}
      </TouchableOpacity>

      {/* Save as Draft link */}
      <TouchableOpacity style={styles.draftLink} onPress={onKeepAsDraft} activeOpacity={0.7}>
        <Text style={styles.draftLinkLabel}>Save as Draft</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
    gap: spacing.sm,
  },
  segControl: {
    flexDirection: 'row',
    backgroundColor: 'rgba(180,170,160,0.2)',
    borderRadius: 8,
    padding: 3,
    gap: 2,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 6,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: colors.bg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 1,
  },
  segBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  segBtnLabelActive: {
    fontFamily: fonts.uiBold,
    color: colors.ink,
  },
  dropdownWrap: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
  },
  dropdownTriggerText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  dropdownOptionSelected: {
    backgroundColor: 'rgba(180,170,160,0.12)',
  },
  dropdownOptionText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  dropdownOptionTextSelected: {
    fontFamily: fonts.uiBold,
  },
  publishBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 13,
    alignItems: 'center',
  },
  publishBtnDisabled: {
    opacity: 0.6,
  },
  publishBtnLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.bg,
    letterSpacing: 0.04,
  },
  draftLink: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  draftLinkLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
  },
})
