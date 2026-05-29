import { useEffect, useCallback, useState, useRef } from 'react'
import { View, Text, StyleSheet, RefreshControl, TouchableOpacity, Modal, ActivityIndicator, ScrollView } from 'react-native'
import Animated, { useSharedValue, useAnimatedStyle } from 'react-native-reanimated'
import { Image } from 'expo-image'
import { FlashList, FlashListRef } from '@shopify/flash-list'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { EntryCard } from '@/components/EntryCard'
import { FeedToggle } from '@/components/FeedToggle'
import { JournalPickerSheet } from '@/components/JournalPickerSheet'
import { EntryWithMedia } from '@/types/database'
import { colors, fonts, spacing } from '@/lib/theme'
import { useFeed } from '@/hooks/useEntries'
import { useJournal, useJournalStore, useActiveSharedJournal } from '@/store/journal.store'
import { useProfile } from '@/store/auth.store'
import { invitationsService } from '@/services/invitations.service'
import { useNotifications } from '@/hooks/useNotifications'
import { NotificationsSheet } from '@/components/NotificationsSheet'
import { DetailMember } from '@/components/MemberDetailSheet'

// ─── Feed item types ──────────────────────────────────────────────────────────
type DateHeaderItem = { type: 'date-header'; dateLabel: string; dateKey: string; hasMedia: boolean; location: string | null }
type EntryItem = { type: 'entry'; entry: EntryWithMedia; groupLocation: string | null }
type FeedItem = DateHeaderItem | EntryItem

function fmtLocation(raw: string | null | undefined): string | null {
  if (!raw) return null
  return raw
    .replace(/,?\s*United States$/i, '')
    .replace(/,?\s*\bUS\b$/i, '')
    .replace(/,?\s*USA$/i, '')
    .trim() || null
}

function buildFeedItems(entries: EntryWithMedia[]): FeedItem[] {
  const sorted = [...entries].sort(
    (a, b) => new Date(b.recorded_at ?? 0).getTime() - new Date(a.recorded_at ?? 0).getTime()
  )

  const items: FeedItem[] = []
  let lastDateKey = ''
  let currentGroupLocation: string | null = null

  for (const entry of sorted) {
    const dateKey = new Date(entry.recorded_at ?? '').toLocaleDateString('en-CA')
    if (dateKey !== lastDateKey) {
      const d = new Date(entry.recorded_at ?? '')
      const dateLabel = d.toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
      }).toUpperCase()
      const hasMedia = entry.entry_media?.some(m => m.type === 'photo' || m.type === 'audio') ?? false
      currentGroupLocation = fmtLocation(entry.location_name)
      items.push({ type: 'date-header', dateLabel, dateKey, hasMedia, location: currentGroupLocation })
      lastDateKey = dateKey
    }
    items.push({ type: 'entry', entry, groupLocation: currentGroupLocation })
  }

  return items
}

// ─── DateHeader ───────────────────────────────────────────────────────────────
function DateHeader({ label, hasMedia, location }: { label: string; hasMedia: boolean; location: string | null }) {
  return (
    <View style={[dateStyles.container, hasMedia ? dateStyles.containerMedia : dateStyles.containerText]}>
      <Text style={dateStyles.label}>{label}</Text>
      {location ? (
        <View style={dateStyles.locationRow}>
          <Ionicons name="location-outline" size={9} color={colors.inkTertiary} />
          <Text style={dateStyles.location}>{location}</Text>
        </View>
      ) : null}
      <View style={dateStyles.rule} />
    </View>
  )
}

const dateStyles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  containerMedia: { paddingBottom: 10 },
  containerText: { paddingBottom: 8 },
  label: {
    fontFamily: fonts.meta,
    fontSize: 10,
    color: colors.inkTertiary,
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 8,
  },
  location: {
    fontFamily: fonts.serif,
    fontSize: 10,
    color: colors.inkTertiary,
    flexShrink: 1,
  },
  rule: {
    width: 44,
    height: 1.5,
    backgroundColor: colors.terracotta,
    marginBottom: 12,
  },
})

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function FeedScreen() {
  const router = useRouter()
  const journal = useJournal()
  const profile = useProfile()
  const { entries, isRefreshing, refresh, loadMore, feedMode } = useFeed()
  const { activeSharedJournalId, setLastTab, feedLoading } = useJournalStore()
  const activeSharedJournal = useActiveSharedJournal()
  const [showJournalPicker, setShowJournalPicker] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const { notifications: feedNotifications, unreadCount, markAllRead: markFeedNotificationsRead, refresh: refreshNotifications } = useNotifications()
  const [showMembers, setShowMembers] = useState(false)
  const [journalMembers, setJournalMembers] = useState<{ user_id: string; role: string; accepted_at?: string | null; profiles: { display_name: string; avatar_url: string | null; id: string } }[]>([])
  const [membersDetailMember, setMembersDetailMember] = useState<DetailMember | null>(null)
  const [membersDetailEmail, setMembersDetailEmail] = useState<string | null>(null)
  const [membersDetailEmailLoading, setMembersDetailEmailLoading] = useState(false)
  const [isLoadingMembers, setIsLoadingMembers] = useState(false)
  const listRef = useRef<FlashListRef<FeedItem> | null>(null)
  const userInitial = profile?.display_name?.charAt(0).toUpperCase() ?? '?'
  const insets = useSafeAreaInsets()

  // Reanimated: hide/show list on UI thread to prevent layout hop + empty state flash
  const listOpacity = useSharedValue(0)
  const animatedListStyle = useAnimatedStyle(() => ({ opacity: listOpacity.value }))

  // Reveal once data is ready; hide while loading
  useEffect(() => {
    listOpacity.value = feedLoading ? 0 : 1
  }, [feedLoading])

  // Callback for FeedToggle to hide before React re-renders on mode switch
  const hideList = useCallback(() => {
    listOpacity.value = 0
  }, [])

  useEffect(() => {
    if (!membersDetailMember) { setMembersDetailEmail(null); return }
    setMembersDetailEmailLoading(true)
    invitationsService.getMemberEmail(membersDetailMember.user_id)
      .then((email) => setMembersDetailEmail(email))
      .catch(() => setMembersDetailEmail(null))
      .finally(() => setMembersDetailEmailLoading(false))
  }, [membersDetailMember?.user_id])

  async function openMembersSheet() {
    if (!activeSharedJournalId) return
    setShowMembers(true)
    setIsLoadingMembers(true)
    try {
      const data = await invitationsService.getMembers(activeSharedJournalId)
      setJournalMembers((data as any) ?? [])
    } catch {
      setJournalMembers([])
    } finally {
      setIsLoadingMembers(false)
    }
  }

  useEffect(() => {
    listOpacity.value = 0
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
    refresh()
  }, [journal?.id, feedMode, activeSharedJournalId])

  useFocusEffect(useCallback(() => {
    setLastTab('feed')
    refresh().then(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false })
    }).catch(() => { })
    refreshNotifications()
  }, [journal?.id]))

  function handlePeopleIcon() {
    openMembersSheet()
  }

  const items = buildFeedItems(entries)

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        {feedMode === 'shared' ? (
          <TouchableOpacity
            style={styles.headerSpacer}
            activeOpacity={0.7}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            onPress={handlePeopleIcon}
          >
            <Ionicons name="people-outline" size={22} color={colors.inkTertiary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerSpacer} />
        )}
        <View style={styles.headerCenter}>
          <Image source={require('../../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
          <Text style={styles.sectionName}>Journal</Text>
        </View>
        <TouchableOpacity
          style={styles.headerSpacer}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={() => setShowNotifications(true)}
        >
          <View>
            <Ionicons name="notifications-outline" size={20} color={colors.inkTertiary} />
            {unreadCount > 0 && <View style={styles.unreadDot} />}
          </View>
        </TouchableOpacity>
      </View>

      {/* Toggle row — below header */}
      <FeedToggle onOurJournalPress={() => setShowJournalPicker(true)} onBeforeModeChange={hideList} />

      <JournalPickerSheet visible={showJournalPicker} onClose={() => setShowJournalPicker(false)} />

      {/* Journal members sheet — single modal, list ↔ detail inline */}
      <Modal visible={showMembers} transparent animationType="slide" onRequestClose={() => {
        if (membersDetailMember) { setMembersDetailMember(null) } else { setShowMembers(false) }
      }}>
        <View style={membersSheetStyles.backdrop}>
          <TouchableOpacity style={membersSheetStyles.backdropTouch} onPress={() => setShowMembers(false)} />
          <View style={[membersSheetStyles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>

            {membersDetailMember ? (
              /* ── Detail page ── */
              <>
                <View style={membersSheetStyles.header}>
                  <TouchableOpacity onPress={() => setMembersDetailMember(null)} hitSlop={12}>
                    <Ionicons name="chevron-back" size={22} color={colors.inkTertiary} />
                  </TouchableOpacity>
                  <Text style={membersSheetStyles.title} numberOfLines={1}>{membersDetailMember.display_name}</Text>
                  <TouchableOpacity onPress={() => { setMembersDetailMember(null); setShowMembers(false) }} hitSlop={12}>
                    <Ionicons name="close" size={20} color={colors.inkTertiary} />
                  </TouchableOpacity>
                </View>
                <View style={membersSheetStyles.divider} />
                <ScrollView style={membersSheetStyles.scrollContent} showsVerticalScrollIndicator={false}>
                  <View style={membersSheetStyles.detailRows}>
                    <View style={membersSheetStyles.detailRow}>
                      <Ionicons name="person-outline" size={16} color={colors.inkTertiary} style={membersSheetStyles.detailIcon} />
                      <Text style={membersSheetStyles.detailLabel}>
                        {membersDetailMember.role === 'owner' ? 'Owner' : membersDetailMember.role === 'co_author' ? 'Co-Author' : 'Connection'}
                      </Text>
                    </View>
                    <View style={membersSheetStyles.detailRow}>
                      <Ionicons name="mail-outline" size={16} color={colors.inkTertiary} style={membersSheetStyles.detailIcon} />
                      {membersDetailEmailLoading
                        ? <ActivityIndicator size="small" color={colors.inkTertiary} />
                        : <Text style={[membersSheetStyles.detailLabel, !membersDetailEmail && membersSheetStyles.detailLabelDim]}>
                          {membersDetailEmail ?? 'Unavailable'}
                        </Text>
                      }
                    </View>
                    <View style={membersSheetStyles.detailRow}>
                      <Ionicons name="calendar-outline" size={16} color={colors.inkTertiary} style={membersSheetStyles.detailIcon} />
                      <Text style={membersSheetStyles.detailLabel}>
                        Member since {membersDetailMember.accepted_at
                          ? new Date(membersDetailMember.accepted_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
                          : '—'}
                      </Text>
                    </View>
                  </View>
                </ScrollView>
              </>
            ) : (
              /* ── List page ── */
              <>
                <View style={membersSheetStyles.header}>
                  <Text style={membersSheetStyles.title}>{activeSharedJournal?.name ?? 'Journal'}</Text>
                  <TouchableOpacity onPress={() => setShowMembers(false)} hitSlop={12}>
                    <Ionicons name="close" size={20} color={colors.inkTertiary} />
                  </TouchableOpacity>
                </View>
                <View style={membersSheetStyles.divider} />
                {isLoadingMembers ? (
                  <ActivityIndicator size="small" color={colors.inkTertiary} style={{ marginVertical: 24 }} />
                ) : journalMembers.length === 0 ? (
                  <Text style={membersSheetStyles.empty}>No members found.</Text>
                ) : (
                  <ScrollView style={membersSheetStyles.scrollContent} showsVerticalScrollIndicator={false}>
                    {journalMembers.map((m, i) => {
                      const name = m.profiles?.display_name ?? 'Unknown'
                      const initial = name.charAt(0).toUpperCase()
                      const bgColor = AVATAR_COLORS[Math.abs(hashStr(m.user_id)) % AVATAR_COLORS.length]
                      const roleLabel = m.role === 'owner' ? 'OWNER' : 'CO-AUTHOR'
                      return (
                        <TouchableOpacity
                          key={m.user_id}
                          style={[membersSheetStyles.row, i < journalMembers.length - 1 && membersSheetStyles.rowBorder]}
                          onPress={() => setMembersDetailMember({
                            user_id: m.user_id,
                            display_name: name,
                            avatar_url: m.profiles?.avatar_url ?? null,
                            role: m.role,
                            accepted_at: m.accepted_at ?? null,
                          })}
                          activeOpacity={0.7}
                        >
                          <View style={[membersSheetStyles.avatar, { backgroundColor: bgColor }]}>
                            {m.profiles?.avatar_url ? (
                              <Image source={{ uri: m.profiles.avatar_url }} style={membersSheetStyles.avatarImage} contentFit="cover" />
                            ) : (
                              <Text style={membersSheetStyles.avatarInitial}>{initial}</Text>
                            )}
                          </View>
                          <Text style={membersSheetStyles.memberName} numberOfLines={1}>{name}</Text>
                          <Text style={membersSheetStyles.memberRole}>{roleLabel}</Text>
                        </TouchableOpacity>
                      )
                    })}
                    {activeSharedJournal?.role === 'owner' && (
                      <TouchableOpacity
                        style={membersSheetStyles.inviteRow}
                        onPress={() => {
                          setShowMembers(false)
                          router.push({
                            pathname: '/(app)/profile/settings/members',
                            params: { journalId: activeSharedJournalId ?? undefined, from: 'feed' },
                          })
                        }}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="person-add-outline" size={16} color={colors.inkSecondary} />
                        <Text style={membersSheetStyles.inviteLabel}>Invite Co-Author</Text>
                      </TouchableOpacity>
                    )}
                  </ScrollView>
                )}
              </>
            )}

          </View>
        </View>
      </Modal>

      <Animated.View style={[styles.listContainer, animatedListStyle]}>
        <FlashList
          ref={listRef}
          data={items}
          keyExtractor={(item) =>
            item.type === 'date-header' ? item.dateKey : item.entry.id
          }
          renderItem={({ item, index }: { item: FeedItem; index: number }) => {
            if (item.type === 'date-header') return <DateHeader label={item.dateLabel} hasMedia={item.hasMedia} location={item.location} />
            const entryLocation = fmtLocation(item.entry.location_name)
            const locationDiffers = !!entryLocation && entryLocation !== item.groupLocation
            return (
              <EntryCard
                entry={item.entry}
                commentPreview={null}
                compact
                showLocation={locationDiffers}
                index={index}
              />
            )
          }}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.ink} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            feedLoading ? null : feedMode === 'personal' ? (
              <View style={styles.empty}>
                <Ionicons name="book-outline" size={44} color={colors.ink} style={styles.emptyOrnament} />
                <View style={styles.emptyRule} />
                <Text style={styles.emptyHeadline}>Your story begins here.</Text>
                <Text style={styles.emptySub}>Every memory starts somewhere - a photo, a feeling, an anecdote.</Text>
                <TouchableOpacity style={styles.emptyBtn} onPress={() => router.push('/(app)/create')} activeOpacity={0.85}>
                  <Text style={styles.emptyBtnLabel}>Write your first entry.</Text>
                </TouchableOpacity>
              </View>
            ) : activeSharedJournalId ? (
              <View style={styles.empty}>
                <Ionicons name="book-outline" size={44} color={colors.ink} style={styles.emptyOrnament} />
                <View style={styles.emptyRule} />
                <Text style={styles.emptyHeadline}>No entries yet.</Text>
                <Text style={styles.emptySub}>Be the first to add a memory to this journal.</Text>
                <TouchableOpacity style={styles.emptyBtn} onPress={() => router.push({ pathname: '/(app)/create', params: { journalId: activeSharedJournalId } } as any)} activeOpacity={0.85}>
                  <Text style={styles.emptyBtnLabel}>Write an entry.</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.empty}>
                <View style={styles.emptyAvatarRow}>
                  <View style={[styles.emptyAvatar, { backgroundColor: colors.ink }]}>
                    <Text style={styles.emptyAvatarInitial}>{userInitial}</Text>
                  </View>
                  <View style={styles.emptyAvatarDashed}>
                    <Text style={styles.emptyAvatarPlus}>+</Text>
                  </View>
                </View>
                <View style={styles.emptyRule} />
                <Text style={styles.emptyHeadline}>A shared space.</Text>
                <Text style={styles.emptySub}>A shared journal to document your moments together.</Text>
                <TouchableOpacity style={styles.emptyBtn} onPress={() => setShowJournalPicker(true)} activeOpacity={0.85}>
                  <Text style={styles.emptyBtnLabel}>Create a shared journal.</Text>
                </TouchableOpacity>
              </View>
            )
          }
        />
      </Animated.View>

      <NotificationsSheet
        visible={showNotifications}
        notifications={feedNotifications}
        markAllRead={markFeedNotificationsRead}
        onClose={() => setShowNotifications(false)}
        refresh={refreshNotifications}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  listContainer: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  headerSpacer: {
    width: 28,
    alignItems: 'flex-end',
  },
  unreadDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.terracotta,
  },
  logo: {
    width: 100,
    height: 22,
  },
  sectionName: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginTop: 4,
    marginBottom: 8,
  },
  list: { paddingBottom: 48 },
  empty: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: 80,
    paddingBottom: spacing.xl,
  },
  emptyOrnament: { opacity: 0.22, marginBottom: 18 },
  emptyRule: {
    width: 28,
    height: 1.5,
    backgroundColor: colors.terracotta,
    marginBottom: 16,
  },
  emptyHeadline: {
    fontFamily: fonts.serif,
    fontSize: 23,
    color: colors.ink,
    textAlign: 'center',
    lineHeight: 33,
    marginBottom: 10,
  },
  emptySub: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 16,
  },
  emptyBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 22,
    paddingVertical: 9,
  },
  emptyBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.bg,
    letterSpacing: 0.8,
  },
  // Our journal empty state avatars
  emptyAvatarRow: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  emptyAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
    zIndex: 2,
  },
  emptyAvatarInitial: {
    fontFamily: fonts.display,
    fontSize: 14,
    color: colors.bg,
  },
  emptyAvatarDashed: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: 'rgba(26,26,22,0.2)',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -10,
  },
  emptyAvatarPlus: {
    fontSize: 18,
    color: 'rgba(26,26,22,0.18)',
    lineHeight: 22,
  },
})

const AVATAR_COLORS = ['#9a9080', '#6a6860', '#b8b0a0', '#1a1a16', '#7a7060']
function hashStr(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

const membersSheetStyles = StyleSheet.create({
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
    maxHeight: '80%',
  },
  scrollContent: {
    flexGrow: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  title: {
    flex: 1,
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    gap: spacing.sm,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  avatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  avatarInitial: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.bg,
  },
  memberName: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  memberRole: {
    fontFamily: fonts.meta,
    fontSize: 9,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    paddingVertical: 24,
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  inviteLabel: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: colors.inkSecondary,
  },
  detailRows: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  detailIcon: { width: 22, marginRight: spacing.xs },
  detailLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  detailLabelDim: { color: colors.inkTertiary },
})
