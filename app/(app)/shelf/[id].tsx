// Entry detail opened from the Shelf — lives in the shelf navigation stack
// so router.back() returns to the shelf, not the feed.
import { useEffect, useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useEntry } from '@/hooks/useEntries'
import { useCanEdit } from '@/store/journal.store'
import { entriesService } from '@/services/entries.service'
import { MediaViewer } from '@/components/MediaViewer'
import { CommentWithAuthor } from '@/types/database'
import { useAuthStore } from '@/store/auth.store'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { colors, fonts } from '@/lib/theme'


export default function ShelfEntryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { entry: liveEntry, isLoading, reload } = useEntry(id)
  const canEditRole = useCanEdit()
  const { user } = useAuthStore()
  const [comments, setComments] = useState<CommentWithAuthor[]>([])
  const [commentText, setCommentText] = useState('')

  const entry = liveEntry
  const canEdit = canEditRole && entry?.author_id === user?.id

  useEffect(() => { reload() }, [id])
  useEffect(() => { if (entry?.is_shared) loadComments() }, [entry?.id])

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
    } catch {
      // Non-fatal
    }
  }

  const date = entry
    ? new Date(entry.recorded_at ?? Date.now()).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      })
    : ''

  const displayComments = comments.map((c) => ({
    id: c.id, author: c.profiles?.display_name ?? 'Unknown', body: c.body ?? c.transcript ?? '',
  }))

  return (
    <View style={styles.overlay}>
      <View style={styles.backdrop} />
      <View style={styles.sheet}>
        <TouchableOpacity style={styles.sheetHeader} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="chevron-down" size={20} color={colors.inkTertiary} />
          <View />
          {canEdit && entry ? (
            <TouchableOpacity
              onPress={() => {
                router.back()
                router.push({ pathname: '/(app)/create', params: { entryId: id } })
              }}
              hitSlop={12}
            >
              <Ionicons name="pencil-outline" size={18} color={colors.inkTertiary} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 20 }} />
          )}
        </TouchableOpacity>

        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {isLoading || !entry ? (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={colors.ink} />
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {entry.entry_media.length > 0 && (
                <MediaViewer media={entry.entry_media} canEdit={canEdit} />
              )}

              <View style={styles.body}>
                <Text style={styles.date}>{date}</Text>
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

              {entry.is_shared && (
                <View style={styles.comments}>
                  <Text style={styles.commentsTitle}>Reflections</Text>
                  {displayComments.map((c) => (
                    <View key={c.id} style={styles.commentRow}>
                      <View style={styles.commenterAvatar}>
                        <Text style={styles.commenterInitial}>{c.author.charAt(0).toUpperCase()}</Text>
                      </View>
                      <View style={styles.commentContent}>
                        <Text style={styles.commentAuthor}>{c.author}</Text>
                        {c.body ? <Text style={styles.commentBody}>{c.body}</Text> : null}
                      </View>
                    </View>
                  ))}
                  <View style={styles.commentInput}>
                    <Input label="" placeholder="Add a reflection…" value={commentText} onChangeText={setCommentText} />
                    <Button label="Post" onPress={submitComment} style={styles.postButton} />
                  </View>
                </View>
              )}
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'transparent', justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.25)' },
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
  body: { padding: 24, gap: 14 },
  date: {
    fontFamily: fonts.ui, fontSize: 11, color: colors.inkTertiary,
    letterSpacing: 1.5, textTransform: 'uppercase',
  },
  title: {
    fontFamily: fonts.display, fontSize: 30, color: colors.ink,
    lineHeight: 38, letterSpacing: -0.5,
  },
  bodyText: { fontFamily: fonts.serif, fontSize: 16, color: colors.inkSecondary, lineHeight: 28 },
  raisedCap: {
    fontFamily: fonts.display,
    fontSize: 29,
    color: colors.ink,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { backgroundColor: colors.border, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  tagText: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSecondary },
  comments: { backgroundColor: colors.surface, padding: 24, gap: 20, marginTop: 8 },
  commentsTitle: {
    fontFamily: fonts.ui, fontSize: 11, letterSpacing: 1.4,
    textTransform: 'uppercase', color: colors.inkTertiary,
  },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  commenterAvatar: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.taupe, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  commenterInitial: { fontFamily: fonts.uiBold, fontSize: 13, color: colors.bg },
  commentContent: { flex: 1, gap: 2 },
  commentAuthor: { fontFamily: fonts.uiBold, fontSize: 13, color: colors.ink },
  commentBody: { fontFamily: fonts.body, fontSize: 15, color: colors.inkSecondary, lineHeight: 22 },
  commentInput: { gap: 8 },
  postButton: { alignSelf: 'flex-end', paddingHorizontal: 20 },
})
