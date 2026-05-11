import { useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Switch,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { Ionicons } from '@expo/vector-icons'
import { useAuthStore, useProfile } from '@/store/auth.store'
import { authService } from '@/services/auth.service'
import { mediaService } from '@/services/media.service'
import { colors, fonts, spacing } from '@/lib/theme'

const SUBJECT_OPTIONS = [
  'Family', 'Travel', 'Food', 'Nature', 'Music',
  'Art', 'Sports', 'Reading', 'Cooking', 'Adventure', 'Other',
]

export default function EditProfileScreen() {
  const router = useRouter()
  const { user, setProfile, reset } = useAuthStore()
  const profile = useProfile()

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [motivation, setMotivation] = useState(profile?.motivation ?? '')
  const [location, setLocation] = useState(profile?.location ?? '')
  const [subjects, setSubjects] = useState<string[]>(profile?.subjects ?? [])
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null)
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(null)
  const [avatarChanged, setAvatarChanged] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showOtherInput, setShowOtherInput] = useState(false)
  const [otherText, setOtherText] = useState('')
  const [isDeletingAccount, setIsDeletingAccount] = useState(false)
  const [photoAnalysisEnabled, setPhotoAnalysisEnabled] = useState<boolean>(
    profile?.photo_analysis_enabled ?? false
  )

  const isDirty =
    avatarChanged ||
    displayName !== (profile?.display_name ?? '') ||
    bio !== (profile?.bio ?? '') ||
    motivation !== (profile?.motivation ?? '') ||
    location !== (profile?.location ?? '') ||
    JSON.stringify(subjects) !== JSON.stringify(profile?.subjects ?? []) ||
    photoAnalysisEnabled !== (profile?.photo_analysis_enabled ?? false)

  async function togglePhotoAnalysis(value: boolean) {
    if (!user) return
    if (value) {
      // Show consent before enabling — do NOT optimistically set state
      Alert.alert(
        'Enable Photo Analysis',
        'When enabled, photos you upload are sent to Anthropic\'s Claude AI to generate a brief description. This helps you search and find photos later. Descriptions are stored only in your private journal and are never used to train AI models.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Enable',
            onPress: async () => {
              try {
                const updated = await authService.updateProfile(user.id, { photo_analysis_enabled: true })
                setProfile(updated)
                setPhotoAnalysisEnabled(true)
              } catch {
                Alert.alert('Error', 'Could not enable photo analysis. Please try again.')
              }
            },
          },
        ]
      )
    } else {
      setPhotoAnalysisEnabled(false)
      try {
        const updated = await authService.updateProfile(user.id, { photo_analysis_enabled: false })
        setProfile(updated)
      } catch {
        setPhotoAnalysisEnabled(true)
        Alert.alert('Error', 'Could not disable photo analysis. Please try again.')
      }
    }
  }

  async function pickAvatar() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow photo access in Settings to upload a profile photo.')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    })
    if (!result.canceled && user) {
      const uri = result.assets[0].uri
      // Show local file URI immediately so user sees the new photo before upload completes
      setLocalAvatarUri(uri)
      setAvatarChanged(true)
      try {
        const path = await mediaService.uploadAvatar(user.id, uri)
        // Append cache-buster so expo-image refetches instead of showing the old cached photo
        setAvatarUrl(`${mediaService.getPublicUrl(path)}?v=${Date.now()}`)
      } catch {
        setLocalAvatarUri(null)
        setAvatarChanged(false)
        Alert.alert('Error', 'Could not upload photo. Please try again.')
      }
    }
  }

  function toggleSubject(s: string) {
    if (s === 'Other') {
      setShowOtherInput(true)
      return
    }
    setSubjects((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    )
  }

  function addOtherSubject() {
    const trimmed = otherText.trim()
    if (!trimmed) return
    setSubjects((prev) => prev.includes(trimmed) ? prev : [...prev, trimmed])
    setOtherText('')
    setShowOtherInput(false)
  }

  async function save() {
    if (!displayName.trim() || !user) return
    setIsSaving(true)
    try {
      const updated = await authService.updateProfile(user.id, {
        display_name: displayName.trim(),
        bio: bio.trim() || null,
        motivation: motivation.trim() || null,
        location: location.trim() || null,
        subjects,
        avatar_url: avatarUrl,
      })
      setProfile(updated)
      router.navigate('/(app)/profile' as any)
    } catch {
      Alert.alert('Error', 'Could not save changes. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  async function performDeleteAccount() {
    if (isDeletingAccount) return
    setIsDeletingAccount(true)
    try {
      await authService.deleteAccount()
      await authService.signOut?.().catch(() => {})
      // Do not call reset() — the SIGNED_OUT event in useAuthListener handles cleanup
    } catch (err: any) {
      setIsDeletingAccount(false)
      let message = err.message ?? 'Failed to delete account. Please try again.'
      try { message = JSON.parse(message).error ?? message } catch {}
      Alert.alert('Error', message)
    }
  }

  function confirmDeleteAccount() {
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and all your journal entries. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Are you absolutely sure?',
              'Every entry, photo, and memory will be deleted forever.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Yes, Delete Everything', style: 'destructive', onPress: performDeleteAccount },
              ]
            ),
        },
      ]
    )
  }

  const initial = displayName.charAt(0).toUpperCase() || '?'
  const avatarUri = localAvatarUri
    ?? (avatarUrl
      ? (avatarUrl.startsWith('http') ? avatarUrl : mediaService.getPublicUrl(avatarUrl))
      : null)

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Nav */}
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Edit Profile</Text>
        <TouchableOpacity
          onPress={save}
          disabled={!isDirty || isSaving || !displayName.trim()}
          hitSlop={12}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={colors.ink} />
          ) : (
            <Text style={[styles.saveBtn, (!isDirty || !displayName.trim()) && styles.saveBtnDisabled]}>
              Save
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

          {/* Avatar */}
          <TouchableOpacity style={styles.avatarWrapper} onPress={pickAvatar} activeOpacity={0.8}>
            <View style={styles.avatar}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarImage} contentFit="cover" />
              ) : (
                <Text style={styles.avatarInitial}>{initial}</Text>
              )}
            </View>
            <View style={styles.avatarBadge}>
              <Ionicons name="camera" size={13} color={colors.bg} />
            </View>
          </TouchableOpacity>

          {/* Name */}
          <View style={styles.section}>
            <Text style={styles.label}>You can call me:</Text>
            <TextInput
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your name"
              placeholderTextColor={colors.inkTertiary}
              returnKeyType="next"
            />
          </View>

          {/* Bio */}
          <View style={styles.section}>
            <Text style={styles.label}>Bio</Text>
            <TextInput
              style={[styles.input, styles.inputMultiline]}
              value={bio}
              onChangeText={setBio}
              placeholder="A few words about you and why you journal…"
              placeholderTextColor={colors.inkTertiary}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {/* Motivation / Quote — hidden for now */}

          {/* Location */}
          <View style={styles.section}>
            <Text style={styles.label}>Location</Text>
            <TextInput
              style={styles.input}
              value={location}
              onChangeText={setLocation}
              placeholder="City, Country"
              placeholderTextColor={colors.inkTertiary}
              returnKeyType="done"
            />
          </View>

          {/* Subjects */}
          <View style={styles.section}>
            <Text style={styles.label}>What You Write About</Text>
            <View style={styles.chipGrid}>
              {SUBJECT_OPTIONS.filter((s) => s !== 'Other').map((s) => {
                const active = subjects.includes(s)
                return (
                  <TouchableOpacity
                    key={s}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => toggleSubject(s)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>{s}</Text>
                  </TouchableOpacity>
                )
              })}
              {/* Custom subject chips from "Other" */}
              {subjects.filter((s) => !SUBJECT_OPTIONS.includes(s)).map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.chip, styles.chipActive]}
                  onPress={() => setSubjects((prev) => prev.filter((x) => x !== s))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.chipLabel, styles.chipLabelActive]}>{s}</Text>
                </TouchableOpacity>
              ))}
              {/* Other button */}
              <TouchableOpacity
                style={styles.chip}
                onPress={() => setShowOtherInput(true)}
                activeOpacity={0.75}
              >
                <Text style={styles.chipLabel}>+ Other</Text>
              </TouchableOpacity>
            </View>
            {showOtherInput && (
              <View style={styles.otherInputRow}>
                <TextInput
                  style={styles.otherInput}
                  value={otherText}
                  onChangeText={setOtherText}
                  placeholder="Add your subject"
                  placeholderTextColor={colors.inkTertiary}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={addOtherSubject}
                />
                <TouchableOpacity
                  style={styles.otherAddBtn}
                  onPress={addOtherSubject}
                  disabled={!otherText.trim()}
                >
                  <Text style={styles.otherAddLabel}>Add</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Photo Analysis */}
          <View style={styles.section}>
            <Text style={styles.label}>AI Features</Text>
            <View style={styles.toggleRow}>
              <View style={styles.toggleInfo}>
                <Text style={styles.toggleTitle}>Photo Analysis</Text>
                <Text style={styles.toggleDesc}>
                  Automatically describe your photos so you can receive customised prompts inspired by your content. Photos are sent to Anthropic's AI for analysis.
                </Text>
              </View>
              <Switch
                value={photoAnalysisEnabled}
                onValueChange={togglePhotoAnalysis}
                trackColor={{ false: colors.border, true: colors.ink }}
                thumbColor={colors.bg}
              />
            </View>
          </View>

          {/* Delete account */}
          <View style={styles.dangerZone}>
            <TouchableOpacity
              onPress={confirmDeleteAccount}
              disabled={isDeletingAccount}
              activeOpacity={0.8}
            >
              <Text style={styles.deleteText}>
                {isDeletingAccount ? 'Deleting…' : 'Delete Account'}
              </Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    height: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  navTitle: {
    fontFamily: fonts.subheading,
    fontSize: 16,
    color: colors.ink,
  },
  saveBtn: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.ink,
  },
  saveBtnDisabled: { color: colors.inkTertiary },

  content: { padding: spacing.md, gap: 24, paddingBottom: 56 },

  avatarWrapper: { alignSelf: 'center', marginBottom: 4 },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: colors.ink,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarImage: { width: 88, height: 88, borderRadius: 44 },
  avatarInitial: {
    fontFamily: fonts.display,
    fontSize: 36,
    color: colors.bg,
  },
  avatarBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.terracotta,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },

  section: { gap: 8 },
  label: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  inputMultiline: {
    minHeight: 100,
    paddingTop: 12,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  otherInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    alignItems: 'center',
  },
  otherInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  otherAddBtn: {
    backgroundColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  otherAddLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.bg,
  },
  chipLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  chipLabelActive: { color: colors.bg },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 8,
  },
  toggleInfo: {
    flex: 1,
    gap: 4,
  },
  toggleTitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  toggleDesc: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkTertiary,
    lineHeight: 17,
  },

  dangerZone: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 16,
  },
  deleteText: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
  },
})
