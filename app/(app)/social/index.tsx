import { useEffect, useCallback, useState } from 'react'
import { View, Text, StyleSheet, RefreshControl, TouchableOpacity, Pressable, Modal, TextInput, Alert, KeyboardAvoidingView, Platform } from 'react-native'
import { Image } from 'expo-image'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import { useRouter } from 'expo-router'
import { FlashList } from '@shopify/flash-list'
import { Ionicons } from '@expo/vector-icons'
import { EntryCard } from '@/components/EntryCard'
import { EntryWithMedia } from '@/types/database'
import { colors, fonts, spacing } from '@/lib/theme'
import { useJournal, useJournalStore } from '@/store/journal.store'
import { entriesService } from '@/services/entries.service'
import { invitationsService } from '@/services/invitations.service'
import { useNotifications } from '@/hooks/useNotifications'
import { NotificationsSheet } from '@/components/NotificationsSheet'

type DateHeaderItem = { type: 'date-header'; dateLabel: string; dateKey: string; location: string | null }
type EntryItem = { type: 'entry'; entry: EntryWithMedia; entryIndex: number; groupLocation: string | null }
type FeedItem = DateHeaderItem | EntryItem

function fmtLocation(raw: string | null | undefined): string | null {
  if (!raw) return null
  return raw
    .replace(/,?\s*United States$/i, '')
    .replace(/,?\s*\bUS\b$/i, '')
    .replace(/,?\s*USA$/i, '')
    .trim() || null
}

// Deterministic avatar color from user id
const AVATAR_COLORS = ['#9a9080', '#6a6860', '#b8b0a0', '#1a1a16', '#7a7060']
function avatarColor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (Math.imul(31, h) + id.charCodeAt(i)) | 0
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}

function buildFeedItems(entries: EntryWithMedia[]): FeedItem[] {
  const sorted = [...entries].sort(
    (a, b) => new Date(b.recorded_at ?? 0).getTime() - new Date(a.recorded_at ?? 0).getTime()
  )
  const items: FeedItem[] = []
  let lastDateKey = ''
  let entryIndex = 0
  let currentGroupLocation: string | null = null
  for (const entry of sorted) {
    const dateKey = new Date(entry.recorded_at ?? '').toLocaleDateString('en-CA')
    if (dateKey !== lastDateKey) {
      const d = new Date(entry.recorded_at ?? '')
      const dateLabel = d.toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
      }).toUpperCase()
      currentGroupLocation = fmtLocation(entry.location_name)
      items.push({ type: 'date-header', dateLabel, dateKey, location: currentGroupLocation })
      lastDateKey = dateKey
    }
    items.push({ type: 'entry', entry, entryIndex: entryIndex++, groupLocation: currentGroupLocation })
  }
  return items
}

// ─── Attribution row ──────────────────────────────────────────────────────────
function AttributionRow({ entry, onPress }: { entry: EntryWithMedia; onPress: () => void }) {
  const name = entry.profiles?.display_name ?? ''
  const initial = name.charAt(0).toUpperCase()
  const color = avatarColor(entry.author_id)
  const avatarUrl = entry.profiles?.avatar_url

  return (
    <Pressable style={attrStyles.row} onPress={onPress}>
      <View style={[attrStyles.avatar, { backgroundColor: color }]}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={attrStyles.avatarImage} contentFit="cover" />
        ) : (
          <Text style={attrStyles.avatarInitial}>{initial}</Text>
        )}
      </View>
      <Text style={attrStyles.name}>{name}</Text>
    </Pressable>
  )
}

const attrStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 8,
  },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  avatarImage: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  avatarInitial: {
    fontFamily: fonts.serif,
    fontSize: 11,
    color: colors.bg,
  },
  name: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.ink,
    flex: 1,
  },
})

export default function SocialScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const journal = useJournal()
  const { setLastTab } = useJournalStore()
  const [entries, setEntries] = useState<EntryWithMedia[]>([])
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [commentPreviews, setCommentPreviews] = useState<
    Record<string, { author: string; text: string; totalCount: number }>
  >({})
  const [filterAuthorId, setFilterAuthorId] = useState<string | null>(null)
  const [showInvite, setShowInvite] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [blockedEmails, setBlockedEmails] = useState<string[]>([])
  const { notifications: socialNotifications, unreadCount, markAllRead: markSocialNotificationsRead, refresh: refreshNotifications } = useNotifications()

  async function sendConnectionInvite() {
    const email = inviteEmail.trim().toLowerCase()
    if (!journal || !email) return
    if (blockedEmails.includes(email)) {
      Alert.alert('Already invited', `${email} has already been invited or is connected.`)
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Invalid email', 'Please enter a valid email address.')
      return
    }
    setIsSending(true)
    try {
      await invitationsService.sendInvitation(journal.id, email, 'connection')
      Alert.alert('Invite sent', `${email} will be able to view and comment on your shared entries.`)
      // Add to blocked list to prevent repeat invites this session
      setBlockedEmails((prev) => [...prev, email])
      setInviteEmail('')
      setShowInvite(false)
    } catch (err: any) {
      let message = err?.message ?? 'Could not send invite. Please try again.'
      try { const p = JSON.parse(message); if (p?.error) message = p.error } catch { }
      if (message.toLowerCase().includes('active invitation already exists')) {
        message = `${email} has already been invited. They should have a link in their inbox.`
      }
      Alert.alert('Already invited', message)
    } finally {
      setIsSending(false)
    }
  }

  // Load pending invitations and existing members to block duplicate sends
  useEffect(() => {
    async function loadBlocked() {
      if (!journal) return
      const blocked = new Set<string>()
      try {
        const pending = await invitationsService.getPendingInvitations(journal.id)
        pending.forEach(p => {
          if (p.email) blocked.add(p.email.toLowerCase())
        })
        const members = await invitationsService.getMembers(journal.id)
        // members may include profiles but not email; fetch via getMemberEmail RPC
        const emailPromises = members.map((m: any) => invitationsService.getMemberEmail(m.user_id))
        const emails = await Promise.all(emailPromises)
        emails.forEach(e => {
          if (e) blocked.add(e.toLowerCase())
        })
        setBlockedEmails(Array.from(blocked))
      } catch (e) {
        // ignore errors, keep any already loaded blocked emails
      }
    }
    loadBlocked()
  }, [journal?.id])
  async function load() {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('load_timeout')), 10000)
    )
    const data = await Promise.race([entriesService.fetchExtendedFeed(), timeout])
    setEntries(data)
  }


  async function refresh() {
    setIsRefreshing(true)
    await load().catch(() => { })
    setIsRefreshing(false)
  }

  useEffect(() => {
    if (journal) load().catch(() => { })
  }, [journal?.id])

  useFocusEffect(useCallback(() => {
    setLastTab('social')
    if (!journal) return
    setIsSending(false)
    setShowInvite(false)
    load().catch(() => { })
    refreshNotifications()
  }, [journal?.id]))

  useEffect(() => {
    const ids = entries.map((e) => e.id)
    if (!ids.length) return
    entriesService.fetchCommentPreviews(ids).then(setCommentPreviews).catch(() => { })
  }, [entries.map((e) => e.id).join(',')])

  const filteredEntries = filterAuthorId ? entries.filter((e) => e.author_id === filterAuthorId) : entries
  const filterName = filterAuthorId
    ? (entries.find((e) => e.author_id === filterAuthorId)?.profiles?.display_name ?? '')
    : ''
  const items = buildFeedItems(filteredEntries)

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerSpacer}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={() => setShowInvite(true)}
        >
          <Ionicons name="person-add-outline" size={20} color={colors.inkTertiary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Image source={require('../../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
          <Text style={styles.sectionName}>Feed</Text>
        </View>
        {filterAuthorId && filterName ? (
          <TouchableOpacity
            style={styles.filterChip}
            activeOpacity={0.7}
            onPress={() => setFilterAuthorId(null)}
          >
            <View style={styles.filterAvatar}>
              <Text style={styles.filterAvatarInitial}>{filterName.charAt(0).toUpperCase()}</Text>
              <View style={styles.filterAvatarBadge}>
                <Text style={styles.filterAvatarBadgeText}>×</Text>
              </View>
            </View>
          </TouchableOpacity>
        ) : (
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
        )}
      </View>

      <FlashList
        key={filterAuthorId ?? 'all'}
        data={items}
        keyExtractor={(item) =>
          item.type === 'date-header' ? item.dateKey : item.entry.id
        }
        renderItem={({ item }: { item: FeedItem }) => {
          if (item.type === 'date-header') {
            return (
              <View style={dateStyles.container}>
                <Text style={dateStyles.label}>{item.dateLabel}</Text>
                {item.location ? (
                  <View style={dateStyles.locationRow}>
                    <Ionicons name="location-outline" size={9} color={colors.inkTertiary} />
                    <Text style={dateStyles.location}>{item.location}</Text>
                  </View>
                ) : null}
                <View style={dateStyles.rule} />
              </View>
            )
          }
          return (
            <View>
              <AttributionRow
                entry={item.entry}
                onPress={() => setFilterAuthorId(item.entry.author_id)}
              />
              <EntryCard
                entry={item.entry}
                commentPreview={commentPreviews[item.entry.id] ?? null}
                compact
                showLocation={!!fmtLocation(item.entry.location_name) && fmtLocation(item.entry.location_name) !== item.groupLocation}
                index={item.entryIndex}
                onPress={() => router.push(`/(app)/social/${item.entry.id}`)}
              />
            </View>
          )
        }}
        refreshControl={
          filterAuthorId ? undefined : (
            <RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.ink} />
          )
        }
        contentContainerStyle={styles.list}
        // @ts-ignore — estimatedItemSize is valid FlashList prop, type def mismatch
        estimatedItemSize={320}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyAvatarRow}>
              {[0.07, 0.05, 0.07, 0.04].map((opacity, i) => (
                <View key={i} style={[styles.emptyAvatarDot, { opacity }]} />
              ))}
            </View>
            <View style={styles.emptyRule} />
            <Text style={styles.emptyHeadline}>A glimpse into the lives of those closest to you.</Text>
            <Text style={styles.emptySub}>Connect with people you know and see what they choose to share.</Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => router.push('/(app)/profile/settings/members')}
              activeOpacity={0.85}
            >
              <Text style={styles.emptyBtnLabel}>Add a connection.</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {/* Connections invite modal */}
      <Modal visible={showInvite} transparent animationType="fade" onRequestClose={() => setShowInvite(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <Pressable style={inviteStyles.backdrop} onPress={() => setShowInvite(false)}>
            <Pressable style={[inviteStyles.sheet, { paddingBottom: Math.max(insets.bottom + 5, 24) }]} onPress={(e) => e.stopPropagation()}>
              <Text style={inviteStyles.title}>Invite a Connection</Text>
              <Text style={inviteStyles.desc}>
                Connections can view and comment on the entries you choose to share.
              </Text>
              <TextInput
                style={inviteStyles.input}
                value={inviteEmail}
                onChangeText={setInviteEmail}
                placeholder="Email address"
                placeholderTextColor={colors.inkTertiary}
                keyboardType="email-address"
                autoCapitalize="none"
                autoFocus
                returnKeyType="send"
                onSubmitEditing={sendConnectionInvite}
              />
              <TouchableOpacity
                style={[inviteStyles.btn, (!inviteEmail.trim() || isSending) && inviteStyles.btnDisabled]}
                onPress={sendConnectionInvite}
                disabled={!inviteEmail.trim() || isSending}
                activeOpacity={0.85}
              >
                <Text style={inviteStyles.btnLabel}>{isSending ? 'Sending…' : 'Send Invite.'}</Text>
              </TouchableOpacity>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      <NotificationsSheet
        visible={showNotifications}
        notifications={socialNotifications}
        markAllRead={markSocialNotificationsRead}
        onClose={() => setShowNotifications(false)}
        refresh={refreshNotifications}
      />
    </SafeAreaView>
  )
}

const inviteStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,20,18,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bg,
    padding: spacing.md,
    gap: 14,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.3,
    marginBottom: 2,
  },
  desc: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkSecondary,
    lineHeight: 19,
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
  btn: {
    backgroundColor: colors.ink,
    paddingVertical: 16,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.4 },
  btnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
})

const dateStyles = StyleSheet.create({
  container: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4 },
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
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
  filterChip: {
    width: 28,
    alignItems: 'flex-end',
    justifyContent: 'center',
    overflow: 'visible',
  },
  filterAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.inkTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterAvatarInitial: {
    fontFamily: fonts.serif,
    fontSize: 12,
    color: colors.bg,
  },
  filterAvatarBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterAvatarBadgeText: {
    fontFamily: fonts.uiBold,
    fontSize: 10,
    color: colors.bg,
    lineHeight: 13,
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
  emptyAvatarRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 22,
  },
  emptyAvatarDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink,
  },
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
})
