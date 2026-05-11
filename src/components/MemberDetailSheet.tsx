import React, { useEffect, useState } from 'react'
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { colors, fonts, spacing } from '@/lib/theme'
import { invitationsService } from '@/services/invitations.service'

export type DetailMember = {
  user_id: string
  display_name: string
  avatar_url: string | null
  role: string
  accepted_at: string | null
  isAlsoConnection?: boolean
}

type Props = {
  visible: boolean
  onClose: () => void
  member: DetailMember | null
  onBack?: () => void
  onJournalTap?: (journalId: string) => void
  onRemove?: () => void
}

const AVATAR_COLORS = ['#9a9080', '#6a6860', '#b8b0a0', '#1a1a16', '#7a7060']
function avatarColor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (Math.imul(31, h) + id.charCodeAt(i)) | 0
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}

function formatMemberSince(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

function roleLabel(role: string, hasSharedJournals: boolean, isAlsoConnection?: boolean): string {
  if (role === 'owner') return 'Owner'
  if (role === 'co_author') return isAlsoConnection ? 'Co-Author & Connection' : 'Co-Author'
  if (role === 'connection' && hasSharedJournals) return 'Co-Author & Connection'
  return 'Connection'
}

export function MemberDetailSheet({ visible, onClose, member, onBack, onJournalTap, onRemove }: Props) {
  const [email, setEmail] = useState<string | null>(null)
  const [journals, setJournals] = useState<{ id: string; name: string; role: string }[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (!visible || !member) {
      setEmail(null)
      setJournals([])
      return
    }
    setIsLoading(true)
    Promise.allSettled([
      invitationsService.getMemberEmail(member.user_id),
      invitationsService.getMemberJournals(member.user_id),
    ]).then(([emailResult, journalsResult]) => {
      setEmail(emailResult.status === 'fulfilled' ? emailResult.value : null)
      setJournals(journalsResult.status === 'fulfilled' ? journalsResult.value : [])
    }).finally(() => setIsLoading(false))
  }, [visible, member?.user_id])

  if (!member) return null

  const initial = member.display_name.charAt(0).toUpperCase()
  const color = avatarColor(member.user_id)
  const isCoAuthor = member.role === 'co_author' || member.role === 'owner' || journals.length > 0

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropTouch} onPress={onClose} />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          {/* Header */}
          <View style={styles.header}>
            {onBack ? (
              <TouchableOpacity onPress={onBack} hitSlop={12}>
                <Ionicons name="chevron-back" size={22} color={colors.inkTertiary} />
              </TouchableOpacity>
            ) : (
              <View style={[styles.avatar, { backgroundColor: color }]}>
                <Text style={styles.avatarInitial}>{initial}</Text>
              </View>
            )}
            <Text style={styles.name} numberOfLines={1}>{member.display_name}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={20} color={colors.inkTertiary} />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {/* Info rows */}
          <View style={styles.rows}>
            <View style={styles.row}>
              <Ionicons name="person-outline" size={16} color={colors.inkTertiary} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{roleLabel(member.role, !isLoading && journals.length > 0, member.isAlsoConnection)}</Text>
            </View>

            <View style={styles.row}>
              <Ionicons name="mail-outline" size={16} color={colors.inkTertiary} style={styles.rowIcon} />
              {isLoading ? (
                <ActivityIndicator size="small" color={colors.inkTertiary} />
              ) : (
                <Text style={[styles.rowLabel, !email && styles.rowLabelDim]}>
                  {email ?? 'Unavailable'}
                </Text>
              )}
            </View>

            <View style={styles.row}>
              <Ionicons name="calendar-outline" size={16} color={colors.inkTertiary} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>
                Member since {formatMemberSince(member.accepted_at)}
              </Text>
            </View>
          </View>

          {/* Journals section — only for co-authors with shared journals */}
          {isCoAuthor && !isLoading && journals.length > 0 && (
            <>
              <View style={styles.divider} />
              <View style={styles.journalsSection}>
                <Text style={styles.journalsLabel}>SHARED JOURNALS</Text>
                {journals.map((j) => (
                  <TouchableOpacity
                    key={j.id}
                    style={styles.journalRow}
                    onPress={onJournalTap ? () => onJournalTap(j.id) : undefined}
                    activeOpacity={onJournalTap ? 0.7 : 1}
                  >
                    <Ionicons name="book-outline" size={14} color={colors.inkTertiary} style={styles.rowIcon} />
                    <Text style={[styles.journalName, !!onJournalTap && styles.journalNameTappable]}>{j.name}</Text>
                    <Text style={styles.journalRole}>{j.role === 'owner' ? 'Owner' : 'Co-Author'}</Text>
                    {onJournalTap && <Ionicons name="chevron-forward" size={12} color={colors.border} />}
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
          {onRemove && (
            <>
              <View style={styles.divider} />
              <TouchableOpacity style={styles.removeBtn} onPress={onRemove} activeOpacity={0.7}>
                <Text style={styles.removeBtnLabel}>
                  {member.role === 'co_author' ? 'Remove Co-Author' : 'Remove Connection'}
                </Text>
              </TouchableOpacity>
            </>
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
    paddingBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarInitial: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.bg,
  },
  name: {
    flex: 1,
    fontFamily: fonts.heading,
    fontSize: 18,
    color: colors.ink,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  rows: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  rowIcon: {
    width: 22,
    marginRight: spacing.xs,
  },
  rowLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  rowLabelDim: {
    color: colors.inkTertiary,
  },
  journalsSection: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.xs,
  },
  journalsLabel: {
    fontFamily: fonts.meta,
    fontSize: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
    marginBottom: 4,
  },
  journalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
  },
  journalName: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkSecondary,
    flex: 1,
  },
  journalNameTappable: {
    color: colors.ink,
  },
  journalRole: {
    fontFamily: fonts.meta,
    fontSize: 9,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
    marginRight: 4,
  },
  removeBtn: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  removeBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.error,
  },
})
