import { useState, useRef, useEffect } from 'react'
import {
  Modal, View, Text, StyleSheet, TouchableOpacity, Pressable,
  TextInput, ActivityIndicator, Alert, Animated, Keyboard, KeyboardAvoidingView, Platform,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useJournalStore, useMemberJournals } from '@/store/journal.store'
import { useProfile } from '@/store/auth.store'
import { useSubscription } from '@/hooks/useSubscription'
import { journalService } from '@/services/journal.service'
import { invitationsService } from '@/services/invitations.service'
import { colors, fonts, spacing } from '@/lib/theme'

interface Props {
  visible: boolean
  onClose: () => void
}

export function JournalPickerSheet({ visible, onClose }: Props) {
  const profile = useProfile()
  const { isPlus } = useSubscription()
  const memberJournals = useMemberJournals()
  const { activeSharedJournalId, setActiveSharedJournalId, setFeedMode, setMemberJournals } = useJournalStore()

  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [leavingId, setLeavingId] = useState<string | null>(null)

  const slideAnim = useRef(new Animated.Value(300)).current

  useEffect(() => {
    if (visible) {
      setShowCreate(false)
      setNewName('')
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 65,
        friction: 11,
      }).start()
    } else {
      Animated.timing(slideAnim, {
        toValue: 300,
        duration: 200,
        useNativeDriver: true,
      }).start()
    }
  }, [visible])

  const canCreate = isPlus

  function selectJournal(id: string) {
    setActiveSharedJournalId(id)
    setFeedMode('shared')
    onClose()
  }

  function confirmDelete(journalId: string, journalName: string) {
    Alert.alert(
      `Delete "${journalName}"?`,
      'This will permanently remove the journal and all its shared entries. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Are you absolutely sure?',
              `"${journalName}" and every entry in it will be deleted forever.`,
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Yes, Delete Journal', style: 'destructive', onPress: () => deleteJournal(journalId) },
              ]
            ),
        },
      ]
    )
  }

  async function deleteJournal(journalId: string) {
    setDeletingId(journalId)
    try {
      await journalService.deleteSharedJournal(journalId)
      const updated = memberJournals.filter((j) => j.id !== journalId)
      setMemberJournals(updated)
      if (activeSharedJournalId === journalId) {
        setActiveSharedJournalId(null)
        setFeedMode('personal')
        onClose()
      }
    } catch (err: any) {
      Alert.alert('Could not delete journal', err?.message ?? 'Please try again.')
    } finally {
      setDeletingId(null)
    }
  }

  function confirmLeave(journalId: string, journalName: string) {
    Alert.alert(
      `Leave "${journalName}"?`,
      'You will lose access to this shared journal.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Are you sure?',
              'You won\'t be able to rejoin unless the owner invites you again.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Leave Journal', style: 'destructive', onPress: () => leaveJournal(journalId) },
              ]
            ),
        },
      ]
    )
  }

  async function leaveJournal(journalId: string) {
    if (!profile) return
    setLeavingId(journalId)
    try {
      await invitationsService.leaveJournal(journalId, profile.id)
      const updated = memberJournals.filter((j) => j.id !== journalId)
      setMemberJournals(updated)
      if (activeSharedJournalId === journalId) {
        setActiveSharedJournalId(null)
        setFeedMode('personal')
        onClose()
      }
    } catch (err: any) {
      Alert.alert('Could not leave journal', err?.message ?? 'Please try again.')
    } finally {
      setLeavingId(null)
    }
  }

  async function createJournal() {
    const name = newName.trim()
    if (!name || !profile) return
    setIsCreating(true)
    try {
      const journal = await journalService.createSharedJournal(profile.id, name)
      const updated = [...memberJournals, { ...journal, role: 'owner' as const }]
      setMemberJournals(updated)
      setActiveSharedJournalId(journal.id)
      setFeedMode('shared')
      onClose()
    } catch (err: any) {
      Alert.alert('Could not create journal', err?.message ?? 'Please try again.')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Animated.View
            style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]}
            // Prevent taps inside the sheet from closing it
            onStartShouldSetResponder={() => true}
          >
            {/* Handle */}
            <View style={styles.handle} />

            {/* Label */}
            <Text style={styles.sectionLabel}>Your Journals</Text>

            {/* Journal list */}
            {memberJournals.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={styles.emptyText}>No shared journals yet.</Text>
              </View>
            ) : (
              memberJournals.map((j, i) => {
                const isActive = j.id === activeSharedJournalId
                return (
                  <TouchableOpacity
                    key={j.id}
                    style={[styles.row, i < memberJournals.length - 1 && styles.rowBorder]}
                    onPress={() => selectJournal(j.id)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.rowLeft}>
                      <View style={[styles.dot, isActive && styles.dotActive]} />
                      <Text style={styles.journalName} numberOfLines={1}>{j.name}</Text>
                    </View>
                    <View style={styles.rowRight}>
                      <Text style={styles.roleLabel}>
                        {j.role === 'owner' ? 'MINE' : 'INVITED'}
                      </Text>
                      {j.role === 'owner' ? (
                        <TouchableOpacity
                          style={styles.deleteBtn}
                          onPress={() => confirmDelete(j.id, j.name)}
                          hitSlop={8}
                          activeOpacity={0.6}
                        >
                          {deletingId === j.id
                            ? <ActivityIndicator size="small" color={colors.inkTertiary} />
                            : <Ionicons name="trash-outline" size={14} color={colors.inkTertiary} />
                          }
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={styles.deleteBtn}
                          onPress={() => confirmLeave(j.id, j.name)}
                          hitSlop={8}
                          activeOpacity={0.6}
                        >
                          {leavingId === j.id
                            ? <ActivityIndicator size="small" color={colors.inkTertiary} />
                            : <Ionicons name="close-outline" size={16} color={colors.inkTertiary} />
                          }
                        </TouchableOpacity>
                      )}
                    </View>
                  </TouchableOpacity>
                )
              })
            )}

            {/* Create form or button */}
            {canCreate && (
              showCreate ? (
                <View style={styles.createBlock}>
                  <TextInput
                    style={styles.input}
                    value={newName}
                    onChangeText={setNewName}
                    placeholder="Journal name"
                    placeholderTextColor={colors.inkTertiary}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={createJournal}
                    maxLength={40}
                  />
                  <TouchableOpacity
                    style={[styles.createBtn, (!newName.trim() || isCreating) && styles.createBtnDisabled]}
                    onPress={createJournal}
                    disabled={!newName.trim() || isCreating}
                    activeOpacity={0.85}
                  >
                    {isCreating
                      ? <ActivityIndicator size="small" color={colors.bg} />
                      : <Text style={styles.createBtnLabel}>Create.</Text>
                    }
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.cancelCreate}
                    onPress={() => { setShowCreate(false); setNewName(''); Keyboard.dismiss() }}
                    hitSlop={8}
                  >
                    <Text style={styles.cancelCreateLabel}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.newBtn}
                  onPress={() => setShowCreate(true)}
                  activeOpacity={0.85}
                >
                  <Ionicons name="add" size={14} color={colors.bg} />
                  <Text style={styles.newBtnLabel}>Create a journal.</Text>
                </TouchableOpacity>
              )
            )}

            <View style={styles.bottomSpacer} />
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,20,18,0.45)',
    justifyContent: 'flex-end',
  },
  kavWrapper: {
    width: '100%',
  },
  sheet: {
    backgroundColor: colors.bg,
    paddingTop: 10,
    paddingHorizontal: spacing.md,
  },
  handle: {
    width: 36,
    height: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 18,
  },
  sectionLabel: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginBottom: 10,
  },

  // ── Journal rows ──
  emptyRow: { paddingVertical: 20, alignItems: 'center' },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkTertiary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1.5,
    borderColor: colors.inkTertiary,
    flexShrink: 0,
  },
  dotActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  journalName: {
    fontFamily: fonts.serif,
    fontSize: 15,
    color: colors.ink,
    flex: 1,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  roleLabel: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  deleteBtn: {
    padding: 2,
  },

  // ── Create block ──
  createBlock: {
    gap: 12,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    marginTop: 4,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  createBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 14,
    alignItems: 'center',
  },
  createBtnDisabled: { opacity: 0.4 },
  createBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  cancelCreate: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  cancelCreateLabel: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkTertiary,
  },

  // ── New journal button ──
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.ink,
    paddingVertical: 14,
    marginTop: 16,
    marginBottom: 16
  },
  newBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  bottomSpacer: { height: 32 },
})
