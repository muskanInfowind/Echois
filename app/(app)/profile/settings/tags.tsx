import { useState, useEffect, useCallback } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Alert, ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useJournalStore } from '@/store/journal.store'
import { entriesService } from '@/services/entries.service'
import { colors, fonts, spacing } from '@/lib/theme'

type TagRow = { tag: string; count: number }

export default function ManageTagsScreen() {
  const router = useRouter()
  const { journal } = useJournalStore()
  const [tags, setTags] = useState<TagRow[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [editingTag, setEditingTag] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')

  const load = useCallback(async () => {
    if (!journal) return
    setIsLoading(true)
    try {
      const data = await entriesService.fetchAllTags(journal.id)
      setTags(data)
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Could not load tags.')
    } finally {
      setIsLoading(false)
    }
  }, [journal])

  useEffect(() => { load() }, [load])

  function startEdit(tag: string) {
    setEditingTag(tag)
    setEditValue(tag)
  }

  async function commitRename() {
    if (!journal || !editingTag) return
    const newTag = editValue.trim().toLowerCase().replace(/[^a-z0-9-\s]/g, '').replace(/\s+/g, '-')
    if (!newTag || newTag === editingTag) {
      setEditingTag(null)
      return
    }
    try {
      await entriesService.renameTag(journal.id, editingTag, newTag)
      setEditingTag(null)
      load()
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Could not rename tag.')
    }
  }

  function confirmDelete(tag: string) {
    Alert.alert(
      `Delete "#${tag}"?`,
      `This will remove the tag from all ${tags.find((t) => t.tag === tag)?.count ?? 0} entries. The entries themselves won't be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!journal) return
            try {
              await entriesService.deleteTag(journal.id, tag)
              load()
            } catch (e: any) {
              Alert.alert('Error', e?.message ?? 'Could not delete tag.')
            }
          },
        },
      ]
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Nav */}
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Manage Tags</Text>
        <View style={{ width: 24 }} />
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.inkTertiary} />
        </View>
      ) : tags.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>No tags yet.</Text>
          <Text style={styles.emptySubtext}>Add tags when writing an entry to organize your memories.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          <Text style={styles.hint}>Tap a tag to rename it.</Text>
          {tags.map(({ tag, count }) => (
            <View key={tag} style={styles.row}>
              {editingTag === tag ? (
                <View style={styles.editRow}>
                  <TextInput
                    style={styles.editInput}
                    value={editValue}
                    onChangeText={setEditValue}
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={commitRename}
                    onBlur={commitRename}
                  />
                  <TouchableOpacity onPress={commitRename} hitSlop={8}>
                    <Ionicons name="checkmark" size={20} color={colors.terracotta} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.tagInfo} onPress={() => startEdit(tag)} activeOpacity={0.7}>
                  <Text style={styles.tagName}>#{tag}</Text>
                  <Text style={styles.tagCount}>{count} {count === 1 ? 'entry' : 'entries'}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => confirmDelete(tag)} hitSlop={8} style={styles.deleteBtn}>
                <Ionicons name="trash-outline" size={18} color={colors.inkTertiary} />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  navTitle: {
    fontFamily: fonts.uiBold,
    fontSize: 16,
    color: colors.ink,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: 10,
  },
  emptyText: {
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.inkTertiary,
    fontStyle: 'italic',
  },
  emptySubtext: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 21,
  },

  list: { paddingVertical: 8 },
  hint: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.inkTertiary,
    paddingHorizontal: spacing.md,
    paddingBottom: 8,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  tagInfo: { flex: 1, gap: 2 },
  tagName: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.ink,
  },
  tagCount: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.inkTertiary,
  },

  editRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.terracotta,
    paddingBottom: 4,
    marginRight: 12,
  },
  editInput: {
    flex: 1,
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.ink,
  },

  deleteBtn: { paddingLeft: 16 },
})
