import React, { useEffect } from 'react'
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  SafeAreaView,
  Alert,
  ActivityIndicator,
} from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { colors, fonts, spacing } from '@/lib/theme'
import { useDrafts } from '@/hooks/useEntries'
import { entriesService } from '@/services/entries.service'
import { useJournalStore } from '@/store/journal.store'
import { EntryWithMedia } from '@/types/database'

const DELETE_WIDTH = 64

function relativeTime(iso: string | null): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (isNaN(t)) return ''
  const diffMs = Date.now() - t
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function DraftRow({
  item,
  onSelect,
  onDelete,
}: {
  item: EntryWithMedia
  onSelect: () => void
  onDelete: () => void
}) {
  const offsetX = useSharedValue(0)
  const title = item.title?.trim() || 'Untitled memory'
  const preview = item.body?.trim()?.slice(0, 60) || ''

  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onUpdate((e) => {
      offsetX.value = Math.max(-DELETE_WIDTH, Math.min(0, e.translationX))
    })
    .onEnd(() => {
      offsetX.value = withSpring(
        offsetX.value < -DELETE_WIDTH / 2 ? -DELETE_WIDTH : 0,
        { damping: 20 }
      )
    })
    .runOnJS(false)

  const deleteStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: DELETE_WIDTH + offsetX.value }],
  }))

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.rowInner}
          onPress={onSelect}
          activeOpacity={0.7}
        >
          <View style={styles.iconWrap}>
            <Ionicons name="document-text-outline" size={18} color={colors.inkTertiary} />
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
            {!!preview && <Text style={styles.rowPreview} numberOfLines={1}>{preview}…</Text>}
            <Text style={styles.rowTime}>{relativeTime(item.updated_at)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.border} />
        </TouchableOpacity>

        <Animated.View style={[styles.deleteAction, deleteStyle]}>
          <TouchableOpacity
            style={styles.deleteActionInner}
            onPress={() =>
              Alert.alert('Delete draft?', title, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: onDelete },
              ])
            }
            activeOpacity={0.85}
          >
            <Ionicons name="trash-outline" size={20} color="#fff" />
          </TouchableOpacity>
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

type Props = {
  visible: boolean
  onClose: () => void
  onSelect: (draftId: string) => void
}

export function DraftPickerSheet({ visible, onClose, onSelect }: Props) {
  const { drafts, isLoading, reload } = useDrafts()
  const { removeDraft } = useJournalStore()

  useEffect(() => {
    if (visible) reload()
  }, [visible, reload])

  async function handleDelete(draft: EntryWithMedia) {
    try {
      await entriesService.deleteEntry(draft.id)
      removeDraft(draft.id)
    } catch {
      Alert.alert('Error', 'Could not delete draft. Please try again.')
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropTouch} onPress={onClose} />
        <SafeAreaView style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {drafts.length > 0 ? `Drafts (${drafts.length})` : 'Drafts'}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={colors.inkTertiary} />
            </View>
          ) : (
            <FlatList
              data={drafts}
              keyExtractor={(d) => d.id}
              renderItem={({ item }) => (
                <DraftRow
                  item={item}
                  onSelect={() => { onClose(); onSelect(item.id) }}
                  onDelete={() => handleDelete(item)}
                />
              )}
              contentContainerStyle={drafts.length === 0 ? styles.emptyContainer : undefined}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Text style={styles.emptyBody}>
                    To create a draft, tap "Save & Preview." then select "Draft" to save an entry here. Revisit any time to edit and publish.
                  </Text>
                </View>
              }
            />
          )}

          {drafts.length > 0 && (
            <View style={styles.hint}>
              <Text style={styles.hintText}>Tap to edit · Swipe left to delete</Text>
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  backdropTouch: { flex: 1 },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '75%',
    paddingBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 20,
    color: colors.ink,
  },
  loadingWrap: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  row: {
    overflow: 'hidden',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  deleteAction: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: DELETE_WIDTH,
    overflow: 'hidden',
  },
  deleteActionInner: {
    flex: 1,
    backgroundColor: '#C0392B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.taupe,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.7,
    flexShrink: 0,
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: {
    fontFamily: fonts.serif,
    fontSize: 16,
    color: colors.ink,
  },
  rowPreview: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  rowTime: {
    fontFamily: fonts.meta,
    fontSize: 12,
    color: colors.inkTertiary,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  empty: { alignItems: 'center', gap: spacing.xs },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 20,
  },
  hint: {
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  hintText: {
    fontFamily: fonts.meta,
    fontSize: 12,
    color: colors.inkTertiary,
  },
})
