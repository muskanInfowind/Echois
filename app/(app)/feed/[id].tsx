import { useEffect, useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
  KeyboardAvoidingView, Platform, Alert,
} from 'react-native'
import { Image } from 'expo-image'
import * as Haptics from 'expo-haptics'
import { ScrollView, Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated'
import { useLocalSearchParams, useRouter, usePathname } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useEntry } from '@/hooks/useEntries'
import { useCanEdit } from '@/store/journal.store'
import { entriesService } from '@/services/entries.service'
import { MediaViewer } from '@/components/MediaViewer'
import { DraftPublishBar } from '@/components/DraftPublishBar'
import { MemberDetailSheet, DetailMember } from '@/components/MemberDetailSheet'
import { CommentWithAuthor } from '@/types/database'
import { useAuthStore } from '@/store/auth.store'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { colors, fonts } from '@/lib/theme'

const DELETE_WIDTH = 68

function CommentRow({
  comment,
  canDelete,
  onDelete,
  onAuthorTap,
}: {
  comment: { id: string; authorId: string; author: string; avatarUrl: string | null; body: string }
  canDelete: boolean
  onDelete: () => void
  onAuthorTap?: (authorId: string, displayName: string) => void
}) {
  const offsetX = useSharedValue(0)

  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onUpdate((e) => {
      if (!canDelete) return
      offsetX.value = Math.max(-DELETE_WIDTH, Math.min(0, e.translationX))
    })
    .onEnd(() => {
      offsetX.value = withSpring(offsetX.value < -DELETE_WIDTH / 2 ? -DELETE_WIDTH : 0, { damping: 20 })
    })
    .runOnJS(false)

  const deleteStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: DELETE_WIDTH + offsetX.value }],
  }))

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.commentRow}>
        <View style={styles.commenterAvatar}>
          {comment.avatarUrl ? (
            <Image source={{ uri: comment.avatarUrl }} style={styles.commenterAvatarImage} contentFit="cover" />
          ) : (
            <Text style={styles.commenterInitial}>{comment.author.charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.commentContent}>
          <TouchableOpacity
            onPress={onAuthorTap ? () => onAuthorTap(comment.authorId, comment.author) : undefined}
            disabled={!onAuthorTap}
            activeOpacity={0.7}
          >
            <Text style={styles.commentAuthor}>{comment.author}</Text>
          </TouchableOpacity>
          {comment.body ? <Text style={styles.commentBody}>{comment.body}</Text> : null}
        </View>
        {canDelete && (
          <Animated.View style={[styles.deleteAction, deleteStyle]}>
            <TouchableOpacity
            style={styles.deleteActionInner}
            onPress={() =>
              Alert.alert('Delete reflection?', undefined, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: onDelete },
              ])
            }
          >
              <Ionicons name="trash-outline" size={18} color="#fff" />
            </TouchableOpacity>
          </Animated.View>
        )}
      </View>
    </GestureDetector>
  )
}

export default function EntryDetailScreen() {
  const { id, isDraft } = useLocalSearchParams<{ id: string; isDraft?: string }>()
  const isDraftMode = isDraft === 'true'
  const router = useRouter()
  const pathname = usePathname()
  const { entry: liveEntry, isLoading, reload } = useEntry(id)
  const canEditRole = useCanEdit()
  const { user } = useAuthStore()
  const [comments, setComments] = useState<CommentWithAuthor[]>([])
  const [commentText, setCommentText] = useState('')
  const [detailMember, setDetailMember] = useState<DetailMember | null>(null)

  const entry = liveEntry
  // Only the entry's author can edit or delete — role alone is not enough
  const canEdit = canEditRole && entry?.author_id === user?.id

  useEffect(() => { reload() }, [id])
  useEffect(() => { if (entry) loadComments() }, [entry?.id])

  async function loadComments() {
    try {
      const data = await entriesService.fetchComments(id)
      setComments(data as CommentWithAuthor[])
    } catch {
      // Non-fatal — comments fail silently
    }
  }

  async function submitComment() {
    if (!commentText.trim() || !user) return
    try {
      await entriesService.addComment(id, user.id, commentText.trim())
      setCommentText('')
      loadComments()
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    } catch {
      Alert.alert('Error', 'Could not post reflection. Please try again.')
    }
  }

  const date = entry
    ? new Date(entry.recorded_at ?? Date.now()).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      })
    : ''

  const displayComments = comments.map((c) => ({
    id: c.id,
    authorId: c.author_id,
    author: c.profiles?.display_name ?? 'Unknown',
    avatarUrl: c.profiles?.avatar_url ?? null,
    body: c.body ?? c.transcript ?? '',
  }))

  async function deleteComment(commentId: string) {
    try {
      await entriesService.deleteComment(commentId)
      loadComments()
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    } catch {
      Alert.alert('Error', 'Could not delete reflection.')
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.overlay}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={24}
    >
      {/* Dim backdrop — visual only, no tap target */}
      <View style={styles.backdrop} />

      {/* Sheet panel */}
      <View style={styles.sheet}>

        {/* Sheet header — chevron-down + handle + optional edit/draft badge */}
        <TouchableOpacity style={styles.sheetHeader} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="chevron-down" size={20} color={colors.inkTertiary} />
          {isDraftMode ? (
            <View style={styles.draftBadge}>
              <Text style={styles.draftBadgeText}>DRAFT</Text>
            </View>
          ) : (
            <View />
          )}
          {canEdit && entry && !isDraftMode ? (
            <TouchableOpacity
              onPress={() => {
                const returnTo = pathname.startsWith('/social') ? 'social' : 'feed'
                router.back()
                router.push({ pathname: '/(app)/create', params: { entryId: id, returnTo } })
              }}
              hitSlop={12}
            >
              <Ionicons name="pencil-outline" size={18} color={colors.inkTertiary} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 20 }} />
          )}
        </TouchableOpacity>

        {isLoading || !entry ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        ) : (
          <ScrollView style={styles.flex} contentContainerStyle={isDraftMode ? styles.contentDraft : styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {entry.entry_media.length > 0 && (
              <MediaViewer media={entry.entry_media} canEdit={canEdit} />
            )}

            <View style={styles.body}>
              <Text style={styles.date}>{date}</Text>
              {entry.location_name ? (
                <View style={styles.locationRow}>
                  <Ionicons name="location-outline" size={9} color={colors.inkTertiary} />
                  <Text style={styles.location} numberOfLines={1}>{entry.location_name.replace(/,?\s*United States$/i, '').replace(/,?\s*\bUS\b$/i, '').replace(/,?\s*USA$/i, '').trim()}</Text>
                </View>
              ) : null}
              {entry.profiles && entry.author_id !== user?.id ? (
                <TouchableOpacity
                  style={styles.authorRow}
                  onPress={() => setDetailMember({
                    user_id: entry.author_id,
                    display_name: entry.profiles!.display_name,
                    avatar_url: null,
                    role: 'co_author',
                    accepted_at: null,
                  })}
                  activeOpacity={0.7}
                >
                  <View style={styles.authorAvatar}>
                    <Text style={styles.authorInitial}>{entry.profiles.display_name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <Text style={styles.authorName}>{entry.profiles.display_name}</Text>
                </TouchableOpacity>
              ) : null}
              {entry.title && <Text style={styles.title}>{entry.title}</Text>}

              {entry.body && (
                <Text style={styles.bodyText}>
                  <Text style={styles.raisedCap}>{entry.body.charAt(0)}</Text>
                  {entry.body.slice(1)}
                </Text>
              )}

              {entry.entry_tags.length > 0 && (
                <View style={styles.tags}>
                  {entry.entry_tags.map((t) => (
                    <View key={t.id} style={styles.tag}>
                      <Text style={styles.tagText}>{t.tag}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {entry.sharing_scope !== 'private' && !isDraftMode && (
              <View style={styles.comments}>
                <Text style={styles.commentsTitle}>Reflections</Text>

                {displayComments.map((c) => (
                  <CommentRow
                    key={c.id}
                    comment={c}
                    canDelete={c.authorId === user?.id}
                    onDelete={() => deleteComment(c.id)}
                    onAuthorTap={c.authorId !== user?.id ? (authorId, displayName) => setDetailMember({
                      user_id: authorId,
                      display_name: displayName,
                      avatar_url: null,
                      role: 'connection',
                      accepted_at: null,
                    }) : undefined}
                  />
                ))}

                <View style={styles.commentInput}>
                  <Input
                    label=""
                    placeholder="Add a reflection…"
                    value={commentText}
                    onChangeText={setCommentText}
                    containerStyle={{ flex: 1 }}
                  />
                  <Button label="Post" onPress={submitComment} style={styles.postButton} />
                </View>
              </View>
            )}
          </ScrollView>
        )}

        {isDraftMode && entry && (
          <DraftPublishBar
            entryId={id}
            onPublished={(dest) => {
              router.back()
              router.navigate(`/(app)/${dest}` as any)
            }}
            onKeepAsDraft={() => router.back()}
          />
        )}
      </View>
      <MemberDetailSheet
        visible={!!detailMember}
        onClose={() => setDetailMember(null)}
        member={detailMember}
      />
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    height: '87%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 8,
  },

  // Sheet header
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 8,
  },


  flex: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 56 },
  contentDraft: { paddingBottom: 180 },
  draftBadge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  draftBadgeText: {
    fontFamily: fonts.uiBold,
    fontSize: 10,
    letterSpacing: 0.1,
    color: colors.inkTertiary,
  },

  // Entry body
  body: { padding: 24, gap: 14 },
  date: {
    fontFamily: fonts.ui,
    fontSize: 11,
    color: colors.inkTertiary,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: -4,
    marginBottom: 2,
  },
  location: {
    fontFamily: fonts.serif,
    fontSize: 10,
    color: colors.inkTertiary,
    flexShrink: 1,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  authorAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitial: {
    fontFamily: fonts.uiBold,
    fontSize: 10,
    color: colors.bg,
  },
  authorName: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkSecondary,
    letterSpacing: 0.3,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.ink,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  bodyText: {
    fontFamily: fonts.serif,
    fontSize: 16,
    color: colors.inkSecondary,
    lineHeight: 28,
  },
  raisedCap: {
    fontFamily: fonts.display,
    fontSize: 29,
    color: colors.ink,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    backgroundColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tagText: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSecondary },

  // Reflections
  comments: {
    backgroundColor: colors.surface,
    padding: 24,
    gap: 20,
    marginTop: 8,
  },
  commentsTitle: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  commenterAvatar: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.taupe,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  commenterAvatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  commenterInitial: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.bg,
  },
  commentContent: { flex: 1, gap: 2 },
  commentAuthor: { fontFamily: fonts.uiBold, fontSize: 13, color: colors.ink },
  commentBody: { fontFamily: fonts.serif, fontSize: 15, color: colors.inkSecondary, lineHeight: 22 },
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
  commentInput: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  postButton: { paddingHorizontal: 16, paddingVertical: 8, minHeight: 36 },
})
