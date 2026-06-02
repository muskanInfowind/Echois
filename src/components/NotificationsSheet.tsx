import React, { useEffect, useRef, useState } from 'react'
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { colors, fonts, spacing } from '@/lib/theme'
import { AppNotification, notificationsService } from '../services/notifications.service'
import { invitationsService } from '../services/invitations.service'

function relativeTime(iso: string): string {
  const t = new Date(iso).getTime()
  if (!iso || isNaN(t)) return ''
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

type Props = {
  visible: boolean
  notifications: AppNotification[]
  markAllRead: () => void
  onClose: () => void
  refresh?: () => void
}

export function NotificationsSheet({ visible, notifications, markAllRead, onClose, refresh }: Props) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [actingOn, setActingOn] = useState<string | null>(null)
  // Snapshot which notifications were unread when the sheet opened, before markAllRead fires
  const [unreadSnapshot, setUnreadSnapshot] = useState(new Set<string>())
  const prevVisibleRef = useRef(false)

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      setUnreadSnapshot(new Set(notifications.filter((n) => !n.is_read).map((n) => n.id)))
    }
    prevVisibleRef.current = visible
  }, [visible, notifications])

  useEffect(() => {
    if (visible) markAllRead()
  }, [visible, markAllRead])

  function handleTap(n: AppNotification) {
    if (!n.entry_id) return
    onClose()
    const base = n.journal_type === 'shared' ? '/(app)/social' : '/(app)/feed'
    router.push(`${base}/${n.entry_id}` as any)
  }

  async function handleAcceptInvite(item: AppNotification) {
    if (!item.invitation?.token) return
    setActingOn(item.id)
    try {
      await invitationsService.acceptInvitation(item.invitation.token)
      await notificationsService.markRead(item.id)
      refresh?.()
    } catch (err: any) {
      Alert.alert('Could not accept', err?.message ?? 'Please try again.')
    } finally {
      setActingOn(null)
    }
  }

  async function handleDeclineInvite(item: AppNotification) {
    if (!item.invitation_id) return
    setActingOn(item.id)
    try {
      await invitationsService.declineInvitation(item.invitation_id)
      // Notification is removed via ON DELETE CASCADE on the invitation row
      refresh?.()
    } catch {
      Alert.alert('Error', 'Could not decline invite. Please try again.')
    } finally {
      setActingOn(null)
    }
  }

  function renderItem({ item }: { item: AppNotification }) {
    const name = item.actor?.display_name ?? null
    const initial = name ? name.charAt(0).toUpperCase() : '?'
    const isActing = actingOn === item.id
    const wasUnread = unreadSnapshot.has(item.id)

    // Invite notification — show Accept/Decline buttons
    if (item.type === 'invite_connection' || item.type === 'invite_co_author') {
      // If invitation is gone (accepted elsewhere or expired), skip the row
      if (!item.invitation) return null
      const journalName = item.invitation?.journal?.name
      const inviteText = item.type === 'invite_connection'
        ? ' invited you to connect.'
        : journalName
          ? ` invited you as a co-author in ${journalName}.`
          : ' invited you as a co-author.'
      return (
        <View style={[styles.row, wasUnread && styles.rowUnread]}>
          {wasUnread && <View style={styles.unreadDot} />}
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowText} numberOfLines={3}>
              <Text style={styles.rowName}>{name ?? 'Someone'}</Text>
              {inviteText}
            </Text>
            <Text style={styles.rowTime}>{relativeTime(item.created_at)}</Text>
            <View style={styles.inviteActions}>
              {isActing ? (
                <ActivityIndicator size="small" color={colors.inkTertiary} />
              ) : (
                <>
                  <TouchableOpacity style={styles.acceptBtn} onPress={() => handleAcceptInvite(item)} activeOpacity={0.8}>
                    <Text style={styles.acceptBtnLabel}>Accept</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeclineInvite(item)} hitSlop={8} activeOpacity={0.7}>
                    <Text style={styles.declineLink}>Decline</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>
      )
    }

    // Shared journal / journal_update notification
    if (item.type === 'journal_update') {
      const title = item.entry?.title?.trim() || item.entry?.body?.trim()?.slice(0, 40) || 'a memory'
      return (
        <TouchableOpacity style={[styles.row, wasUnread && styles.rowUnread]} onPress={() => handleTap(item)} activeOpacity={0.7}>
          {wasUnread && <View style={styles.unreadDot} />}
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowText} numberOfLines={2}>
              <Text style={styles.rowName}>{name ?? 'Someone'}</Text>
              {' added '}
              <Text style={styles.rowEntry}>{title}</Text>
              {' to a shared journal'}
            </Text>
            <Text style={styles.rowTime}>{relativeTime(item.created_at)}</Text>
          </View>
        </TouchableOpacity>
      )
    }

    // Comment notification
    const title = item.entry?.title?.trim() || item.entry?.body?.trim()?.slice(0, 40) || 'your entry'
    return (
      <TouchableOpacity style={[styles.row, wasUnread && styles.rowUnread]} onPress={() => handleTap(item)} activeOpacity={0.7}>
        {wasUnread && <View style={styles.unreadDot} />}
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.rowBody}>
          <Text style={styles.rowText} numberOfLines={2}>
            <Text style={styles.rowName}>{name ?? 'Someone'}</Text>
            {' reflected on '}
            <Text style={styles.rowEntry}>{title}</Text>
          </Text>
          <Text style={styles.rowTime}>{relativeTime(item.created_at)}</Text>
        </View>
      </TouchableOpacity>
    )
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropTouch} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Notifications</Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </TouchableOpacity>
          </View>

          <FlatList
            data={notifications}
            keyExtractor={(n) => n.id}
            renderItem={renderItem}
            contentContainerStyle={notifications.length === 0 ? styles.emptyContainer : undefined}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No notifications yet.</Text>
                <Text style={styles.emptyBody}>When someone reflects on your entries, you'll see it here.</Text>
              </View>
            }
          />
        </View>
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
  backdropTouch: {
    flex: 1,
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    // paddingBottom is applied dynamically via insets.bottom in the component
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
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  rowUnread: {
    backgroundColor: colors.surface,
  },
  unreadDot: {
    position: 'absolute',
    left: 7,
    top: '50%' as any,
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.terracotta,
    marginTop: -2.5,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.taupe,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.surface,
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    lineHeight: 20,
  },
  rowName: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.ink,
  },
  rowEntry: {
    fontFamily: fonts.serif,
    fontSize: 14,
    color: colors.inkSecondary,
  },
  rowTime: {
    fontFamily: fonts.meta,
    fontSize: 12,
    color: colors.inkTertiary,
  },
  inviteActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  acceptBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  acceptBtnLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 12,
    color: colors.bg,
    letterSpacing: 0.5,
  },
  declineLink: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    fontFamily: fonts.serif,
    fontSize: 17,
    color: colors.ink,
  },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 20,
  },
})
