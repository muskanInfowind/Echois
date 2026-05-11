import { useState } from 'react'
import { useSubscription } from '@/hooks/useSubscription'
import {
  View, Text, StyleSheet, TouchableOpacity, Modal,
  FlatList, ScrollView, ActivityIndicator,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { usePromptLibrary } from '@/hooks/usePromptLibrary'
import { CreatePromptSheet } from '@/components/CreatePromptSheet'
import { colors, fonts, spacing, radius } from '@/lib/theme'
import { Prompt, UserPrompt } from '@/types/database'
import { SavedPromptWithBody } from '@/services/prompts.service'

type SelectedPrompt = { body: string; id?: string; isMine?: boolean }
type Tab = 'suggestions' | 'saved' | 'custom'

interface PromptPickerProps {
  visible: boolean
  onSelect: (prompt: SelectedPrompt) => void
  onClose: () => void
}

function reminderLabel(p: UserPrompt): string | null {
  if (p.reminder_type === 'date' && p.reminder_date) {
    return new Date(p.reminder_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }
  if (p.reminder_type === 'frequency' && p.reminder_freq) {
    return p.reminder_freq.charAt(0).toUpperCase() + p.reminder_freq.slice(1)
  }
  return null
}

export function PromptPicker({ visible, onSelect, onClose }: PromptPickerProps) {
  const [activeTab, setActiveTab] = useState<Tab>('suggestions')
  const [showCreate, setShowCreate] = useState(false)
  const [showAi, setShowAi] = useState(false)
  const lib = usePromptLibrary()
  const { isPlus } = useSubscription()

  const TABS: { id: Tab; label: string }[] = [
    { id: 'suggestions', label: 'Suggestions' },
    { id: 'saved',       label: 'Saved' },
    { id: 'custom',      label: 'Custom' },
  ]

  // ── Suggestions tab ───────────────────────────────────────────────────────────

  function renderBuiltInRow({ item }: { item: Prompt }) {
    return (
      <TouchableOpacity style={styles.promptRow} onPress={() => onSelect({ body: item.body, id: item.id })} activeOpacity={0.7}>
        <Text style={styles.promptText} numberOfLines={3}>{item.body}</Text>
        {isPlus && (
          <TouchableOpacity
            hitSlop={8}
            onPress={() => {
              lib.toggleSave(item.id, item)
              if (!lib.isSaved(item.id)) setActiveTab('saved')
            }}
            style={styles.bookmarkBtn}
          >
            <Ionicons
              name={lib.isSaved(item.id) ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={lib.isSaved(item.id) ? colors.ink : colors.inkTertiary}
            />
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    )
  }

  function renderSuggestions() {
    return (
      <View style={styles.forYouContainer}>
        {/* Chip row — All first, then For You pill, then categories, then refresh (always reserved) */}
        <View style={styles.chipRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={styles.chipsContent} nestedScrollEnabled>
            <TouchableOpacity
              style={[styles.chip, !showAi && lib.activeCategory === null && styles.chipActive]}
              onPress={() => { setShowAi(false); lib.setActiveCategory(null) }}
            >
              <Text style={[styles.chipLabel, !showAi && lib.activeCategory === null && styles.chipLabelActive]}>All</Text>
            </TouchableOpacity>
            {/* For You pill — Plus only */}
            {lib.isPlus && (
              <TouchableOpacity
                style={[styles.chip, styles.chipForYou, showAi && styles.chipActive]}
                onPress={() => {
                  setShowAi(true)
                  if (lib.aiPrompts.length === 0 && !lib.isLoadingAi) lib.refreshAiPrompts([])
                }}
              >
                <Ionicons name="sparkles" size={11} color={showAi ? colors.surface : colors.terracotta} style={{ marginRight: 4 }} />
                <Text style={[styles.chipLabel, showAi && styles.chipLabelActive]}>For You</Text>
              </TouchableOpacity>
            )}
            {lib.categories.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.chip, !showAi && lib.activeCategory === c && styles.chipActive]}
                onPress={() => { setShowAi(false); lib.setActiveCategory(c) }}
              >
                <Text style={[styles.chipLabel, !showAi && lib.activeCategory === c && styles.chipLabelActive]}>
                  {c.charAt(0).toUpperCase() + c.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Refresh button — always rendered to hold its space; invisible when not in For You mode */}
          <TouchableOpacity
            onPress={() => lib.refreshAiPrompts(lib.aiPrompts)}
            disabled={lib.isLoadingAi || !showAi}
            hitSlop={8}
            style={[styles.chipRefreshBtn, !showAi && { opacity: 0 }]}
          >
            {lib.isLoadingAi
              ? <ActivityIndicator size="small" color={colors.inkTertiary} />
              : <Ionicons name="refresh-outline" size={18} color={colors.inkSecondary} />
            }
          </TouchableOpacity>
        </View>

        {/* List — AI prompts or built-in prompts depending on chip selection */}
        {showAi && lib.isPlus ? (
          <FlatList
            data={lib.aiPrompts}
            keyExtractor={(_, i) => `ai-${i}`}
            renderItem={({ item }) => {
              const saved = lib.isSavedAi(item)
              return (
                <TouchableOpacity style={styles.promptRow} onPress={() => onSelect({ body: item })} activeOpacity={0.7}>
                  <Text style={styles.promptText} numberOfLines={3}>{item}</Text>
                  <TouchableOpacity
                    hitSlop={8}
                    style={styles.bookmarkBtn}
                    onPress={() => saved ? lib.unsaveAiPrompt(lib.savedAi.find(p => p.body === item)!.id) : lib.saveAiPrompt(item)}
                  >
                    <Ionicons
                      name={saved ? 'bookmark' : 'bookmark-outline'}
                      size={18}
                      color={saved ? colors.ink : colors.inkTertiary}
                    />
                  </TouchableOpacity>
                </TouchableOpacity>
              )
            }}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            style={styles.forYouList}
            ListEmptyComponent={
              lib.isLoadingAi ? null : (
                <Text style={styles.empty}>
                  {lib.aiError ?? 'Tap refresh to generate prompts just for you.'}
                </Text>
              )
            }
          />
        ) : (
          <FlatList
            data={lib.builtIn}
            keyExtractor={(p) => p.id}
            renderItem={renderBuiltInRow}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            style={styles.forYouList}
            ListEmptyComponent={<Text style={styles.empty}>No prompts for this topic yet.</Text>}
          />
        )}
      </View>
    )
  }

  // ── Saved tab ─────────────────────────────────────────────────────────────────

  function renderSaved() {
    if (!lib.isPlus) return <UpgradeGate message="Save your favorite prompts and access them whenever." />
    // Combine built-in saved + AI-bookmarked, newest first
    const builtInItems = lib.saved.map((s) => ({ kind: 'builtin' as const, key: s.id, body: s.prompts.body, promptId: s.prompt_id, aiId: undefined }))
    const aiItems = lib.savedAi.map((p) => ({ kind: 'ai' as const, key: p.id, body: p.body, promptId: undefined, aiId: p.id }))
    const all = [...builtInItems, ...aiItems].sort((a, b) => a.key < b.key ? 1 : -1)
    return (
      <FlatList
        data={all}
        keyExtractor={(s) => s.key}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.promptRow} onPress={() => onSelect({ body: item.body })} activeOpacity={0.7}>
            <Text style={styles.promptText} numberOfLines={3}>{item.body}</Text>
            <TouchableOpacity
              hitSlop={8}
              style={styles.bookmarkBtn}
              onPress={() => item.kind === 'builtin'
                ? lib.toggleSave(item.promptId!)
                : lib.unsaveAiPrompt(item.aiId!)
              }
            >
              <Ionicons name="bookmark" size={18} color={colors.ink} />
            </TouchableOpacity>
          </TouchableOpacity>
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Text style={styles.empty}>Bookmark prompts from the Suggestions tab.</Text>}
      />
    )
  }

  // ── Custom tab ────────────────────────────────────────────────────────────────

  function renderCustomRow({ item }: { item: UserPrompt }) {
    const label = reminderLabel(item)
    return (
      <TouchableOpacity
        style={styles.promptRow}
        onPress={() => onSelect({ body: item.body, id: item.id, isMine: true })}
        activeOpacity={0.7}
      >
        <Text style={styles.promptText} numberOfLines={3}>{item.body}</Text>
        <View style={styles.mineRight}>
          {label && <Text style={styles.reminderTag}>{label}</Text>}
          <TouchableOpacity hitSlop={8} onPress={() => lib.deleteUserPrompt(item.id)} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={16} color={colors.inkTertiary} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    )
  }

  function renderCustom() {
    if (!lib.isPlus) return <UpgradeGate message="Create your own prompts with reminders. Plus+ only." />
    return (
      <FlatList
        data={lib.mine}
        keyExtractor={(p) => p.id}
        renderItem={renderCustomRow}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Text style={styles.empty}>Write your first custom prompt below.</Text>}
        ListFooterComponent={
          <TouchableOpacity style={styles.addPromptBtn} onPress={() => setShowCreate(true)} activeOpacity={0.85}>
            <Text style={styles.addPromptBtnLabel}>Add Prompt.</Text>
          </TouchableOpacity>
        }
      />
    )
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        {/* Tap-to-dismiss backdrop */}
        <TouchableOpacity style={[StyleSheet.absoluteFill, styles.overlay]} activeOpacity={1} onPress={onClose} />

        <View style={styles.sheet}>
          {/* Handle */}
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.heading}>Prompts</Text>
            <View style={styles.headerRight}>
                <TouchableOpacity onPress={onClose} hitSlop={10} activeOpacity={0.7}>
                <Ionicons name="close" size={22} color={colors.inkTertiary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Tabs */}
          <View style={styles.tabs}>
            {TABS.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.tab, activeTab === t.id && styles.tabActive]}
                onPress={() => setActiveTab(t.id)}
                activeOpacity={0.7}
              >
                <Text style={[styles.tabLabel, activeTab === t.id && styles.tabLabelActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Content */}
          <View style={styles.content}>
            {activeTab === 'suggestions' && renderSuggestions()}
            {activeTab === 'saved'  && renderSaved()}
            {activeTab === 'custom' && renderCustom()}
          </View>
        </View>

        {/* CreatePromptSheet renders as an overlay inside this Modal (no nested Modal) */}
        <CreatePromptSheet
          visible={showCreate}
          onClose={() => setShowCreate(false)}
          onCreate={async (body, opts) => {
            await lib.createUserPrompt(body, opts)
          }}
        />
      </View>
    </Modal>
  )
}

function UpgradeGate({ message }: { message: string }) {
  return (
    <View style={styles.gate}>
      <Ionicons name="lock-closed-outline" size={28} color={colors.inkTertiary} />
      <Text style={styles.gateText}>{message}</Text>
      <Text style={styles.gateHint}>Upgrade to Plus to unlock.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 12,
    height: '82%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
  },
  heading: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },

  // Tabs
  tabs: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: colors.ink,
  },
  tabLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  tabLabelActive: {
    color: colors.surface,
  },

  // Category chips row
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  chips: {
    flexGrow: 0,
    flexShrink: 1,
  },
  chipsContent: {
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipForYou: {
    borderColor: colors.terracotta,
  },
  chipActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  chipLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  chipLabelActive: {
    color: colors.surface,
  },
  chipRefreshBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    flexShrink: 0,
  },

  // Content area
  content: {
    flex: 1,
  },
  forYouContainer: {
    flex: 1,
  },
  forYouList: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: 40,
  },

  // Prompt rows
  promptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: spacing.md,
  },
  promptText: {
    flex: 1,
    fontFamily: fonts.serif,
    fontSize: 16,
    color: colors.ink,
    lineHeight: 23,
    fontStyle: 'italic',
  },
  bookmarkBtn: {
    paddingLeft: 4,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  empty: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    paddingTop: spacing.xl,
  },

  // Mine tab
  mineRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  reminderTag: {
    fontFamily: fonts.meta,
    fontSize: 11,
    color: colors.inkTertiary,
    letterSpacing: 0.3,
  },
  deleteBtn: {
    paddingLeft: 4,
  },
  addPromptBtn: {
    alignSelf: 'center',
    backgroundColor: colors.ink,
    paddingHorizontal: 22,
    paddingVertical: 12,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  addPromptBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  // Upgrade gate
  gate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  gateText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  gateHint: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.ink,
  },
})
