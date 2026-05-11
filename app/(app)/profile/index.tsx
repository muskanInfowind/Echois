import { useState, useEffect } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Modal } from 'react-native'
import { entriesService } from '@/services/entries.service'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { useProfile, useAuthStore } from '@/store/auth.store'
import { useJournalStore } from '@/store/journal.store'
import { useSubscription } from '@/hooks/useSubscription'
import { authService } from '@/services/auth.service'
import { mediaService } from '@/services/media.service'
import { invitationsService } from '@/services/invitations.service'
import { colors, fonts, spacing } from '@/lib/theme'

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  co_author: 'Co-Author',
  connection: 'Connection',
}


type Member = { id: string; display_name: string; avatar_url: string | null; role: string }

export default function ProfileScreen() {
  const router = useRouter()
  const profile = useProfile()
  const { isPlus, canUseTags } = useSubscription()
  const { user, setProfile } = useAuthStore()
  const { journal, setFeedMode } = useJournalStore()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const connectionCount = members.filter((m) => m.role === 'connection').length
  const [totalEntries, setTotalEntries] = useState(0)
  const [avatarFullscreen, setAvatarFullscreen] = useState(false)
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false)
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(null)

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
      setLocalAvatarUri(uri)
      try {
        const path = await mediaService.uploadAvatar(user.id, uri)
        const newUrl = `${mediaService.getPublicUrl(path)}?v=${Date.now()}`
        const updated = await authService.updateProfile(user.id, { avatar_url: newUrl })
        setProfile(updated)
      } catch {
        setLocalAvatarUri(null)
        Alert.alert('Error', 'Could not upload photo. Please try again.')
      }
    }
  }

  useEffect(() => {
    if (!journal?.id) return
    invitationsService.getMembers(journal.id)
      .then((data: any[]) => { if (data?.length) setMembers(data.map((m) => ({ id: m.user_id, display_name: m.profiles?.display_name ?? '?', avatar_url: m.profiles?.avatar_url ?? null, role: m.role }))) })
      .catch(() => {})
  }, [journal?.id])

  useEffect(() => {
    entriesService.countMyEntries().then(setTotalEntries).catch(() => {})
  }, [])

  if (!profile) return null


  async function signOut() {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive', onPress: async () => {
          setIsSigningOut(true)
          const signOutTimeout = setTimeout(() => {
            setIsSigningOut(false)
            Alert.alert('Sign out failed', 'Request timed out. Please try again.')
          }, 10000)
          try {
            await authService.signOut()
            // Do not call reset() here — the SIGNED_OUT event in useAuthListener
            // already calls reset() + resetJournal(), and _layout.tsx handles navigation.
            // Calling reset() manually here causes a double-reset crash.
          } catch {
            Alert.alert('Sign out failed', 'Please try again.')
          } finally {
            clearTimeout(signOutTimeout)
            setIsSigningOut(false)
          }
        },
      },
    ])
  }

  const initial = profile.display_name.charAt(0).toUpperCase()

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.navBar}>
        <View style={styles.navSpacer} />
        <View style={styles.navCenter}>
          <Image source={require('../../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
          <Text style={styles.sectionName}>Profile</Text>
        </View>
        <TouchableOpacity
          style={styles.navSpacer}
          onPress={() => router.push('/(app)/profile/settings' as any)}
          hitSlop={12}
          activeOpacity={0.7}
        >
          <Ionicons name="pencil-outline" size={20} color={colors.inkTertiary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Avatar + name */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => {
              if (localAvatarUri || profile.avatar_url) {
                setAvatarSheetVisible(true)
              } else {
                pickAvatar()
              }
            }}
            activeOpacity={0.85}
          >
            <View style={styles.avatar}>
              {(localAvatarUri || profile.avatar_url) ? (
                <Image source={{ uri: localAvatarUri ?? profile.avatar_url! }} style={styles.avatarImage} contentFit="cover" />
              ) : (
                <Text style={styles.avatarInitial}>{initial}</Text>
              )}
            </View>
          </TouchableOpacity>
          <Text style={styles.name}>{profile.display_name}</Text>

          {/* Location · Year joined */}
          {(profile.location || profile.created_at) && (
            <Text style={styles.meta}>
              {[
                profile.location,
                profile.created_at && `Since ${new Date(profile.created_at).getFullYear()}`,
              ].filter(Boolean).join('  ·  ')}
            </Text>
          )}

          {/* Author bio — editorial serif paragraph */}
          {profile.bio && <Text style={styles.bio}>{profile.bio}</Text>}

          {/* Subject chips */}
          {profile.subjects && profile.subjects.length > 0 && (
            <View style={styles.subjectsRow}>
              {profile.subjects.map((s) => (
                <View key={s} style={styles.subjectChip}>
                  <Text style={styles.subjectLabel}>{s}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          <TouchableOpacity
            style={styles.stat}
            onPress={() => { setFeedMode('personal'); router.navigate('/(app)/feed' as any) }}
            activeOpacity={0.7}
          >
            <Text style={styles.statNumber}>{totalEntries}</Text>
            <Text style={styles.statLabel}>Memories</Text>
          </TouchableOpacity>
          <View style={styles.statDivider} />
          <TouchableOpacity
            style={styles.stat}
            onPress={() => router.push('/(app)/profile/settings/members' as any)}
            activeOpacity={0.7}
          >
            <Text style={styles.statNumber}>{connectionCount}</Text>
            <Text style={styles.statLabel}>Connections</Text>
          </TouchableOpacity>
        </View>

        {/* Subscription */}
        {!isPlus && (
          <TouchableOpacity
            style={styles.upgradeCard}
            onPress={() => router.push('/(app)/profile/settings/subscription' as any)}
            activeOpacity={0.85}
          >
            <View>
              <Text style={styles.upgradeHeading}>Your story deserves more room.</Text>
              <Text style={styles.upgradeBody}>Voice and video entries, tags, archive, and more.</Text>
            </View>
            <View style={styles.upgradeButton}>
              <Text style={styles.upgradeButtonLabel}>Upgrade.</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <SettingsRow
            icon="person-add-outline"
            label="Manage Members"
            onPress={() => router.push('/(app)/profile/settings/members' as any)}
          />
          <SettingsRow
            icon="pricetag-outline"
            label="Manage Tags"
            onPress={() => {
              if (canUseTags) {
                router.push('/(app)/profile/settings/tags' as any)
              } else {
                Alert.alert('Tags', 'Organize entries with custom tags on Echois Plus.', [
                  { text: 'Not now', style: 'cancel' },
                  { text: 'Upgrade', onPress: () => router.push('/(app)/profile/settings/subscription' as any) },
                ])
              }
            }}
            locked={!canUseTags}
          />
          <SettingsRow
            icon="notifications-outline"
            label="Notifications"
            onPress={() => router.push('/(app)/profile/settings/notifications' as any)}
          />
          <SettingsRow
            icon="card-outline"
            label="Subscription"
            onPress={() => router.push('/(app)/profile/settings/subscription' as any)}
          />
          <SettingsRow
            icon="lock-closed-outline"
            label="Email & Password"
            onPress={() => router.push('/(app)/profile/settings/change-password' as any)}
          />
          <SettingsRow
            icon="information-circle-outline"
            label="About"
            onPress={() => router.push('/(app)/profile/settings/about' as any)}
          />
        </View>

        {/* Sign out */}
        <TouchableOpacity style={styles.signOut} onPress={signOut} disabled={isSigningOut}>
          <Text style={styles.signOutText}>{isSigningOut ? 'Signing out…' : 'Sign Out'}</Text>
        </TouchableOpacity>

      </ScrollView>

      {/* Avatar action sheet */}
      <Modal visible={avatarSheetVisible} transparent animationType="fade" onRequestClose={() => setAvatarSheetVisible(false)}>
        <TouchableOpacity
          style={styles.sheetOverlay}
          activeOpacity={1}
          onPress={() => setAvatarSheetVisible(false)}
        >
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => { setAvatarSheetVisible(false); setAvatarFullscreen(true) }}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetRowLabel}>View Photo</Text>
            </TouchableOpacity>
            <View style={styles.sheetDivider} />
            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => { setAvatarSheetVisible(false); pickAvatar() }}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetRowLabel}>Change Photo</Text>
            </TouchableOpacity>
            <View style={styles.sheetDivider} />
            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => setAvatarSheetVisible(false)}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetRowLabelMuted}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Fullscreen avatar viewer */}
      <Modal visible={avatarFullscreen} transparent animationType="fade" onRequestClose={() => setAvatarFullscreen(false)}>
        <View style={styles.avatarModal}>
          <TouchableOpacity style={styles.avatarModalClose} onPress={() => setAvatarFullscreen(false)} hitSlop={16}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {profile.avatar_url && (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarModalImage} contentFit="contain" />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  )
}

function SettingsRow({
  icon, label, onPress, locked = false,
}: { icon: string; label: string; onPress: () => void; locked?: boolean }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.7}>
      <Ionicons name={icon as any} size={20} color={locked ? colors.inkTertiary : colors.ink} />
      <Text style={[styles.rowLabel, locked && styles.rowLabelLocked]}>{label}</Text>
      {locked
        ? <Ionicons name="lock-closed-outline" size={15} color={colors.inkTertiary} />
        : <Ionicons name="chevron-forward" size={16} color={colors.inkTertiary} />
      }
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  navSpacer: {
    width: 28,
    alignItems: 'flex-end',
  },
  navCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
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

  content: { padding: spacing.md, gap: 28, paddingBottom: 56 },

  // Header
  header: { alignItems: 'center', gap: 8, paddingTop: 12 },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: colors.ink,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  avatarImage: { width: 88, height: 88, borderRadius: 44 },
  avatarInitial: {
    fontFamily: fonts.display,
    fontSize: 36,
    color: colors.bg,
  },
  name: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  meta: {
    fontFamily: fonts.ui,
    fontSize: 12,
    letterSpacing: 0.5,
    color: colors.inkTertiary,
    textAlign: 'center',
  },
  bio: {
    fontFamily: fonts.serif,
    fontSize: 15,
    fontStyle: 'italic',
    color: colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
  subjectsRow: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    justifyContent: 'center' as const,
    gap: 8,
  },
  subjectChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  subjectLabel: {
    fontFamily: fonts.meta,
    fontSize: 9,
    letterSpacing: 1.5,
    textTransform: 'uppercase' as const,
    color: colors.inkSecondary,
  },
  // Stats
  statsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  stat: { flex: 1, alignItems: 'center', paddingTop: 20, paddingBottom: 16, paddingHorizontal: 16, gap: 2 },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  statNumber: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.ink,
    lineHeight: 36,
  },
  statLabel: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },

  // Upgrade card
  upgradeCard: {
    backgroundColor: colors.ink,
    padding: 20,
    gap: 16,
  },
  upgradeHeading: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.bg,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  upgradeBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: `${colors.bg}AA`,
    lineHeight: 20,
  },
  upgradeButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.terracotta,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  upgradeButtonLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.bg,
  },

  // Section
  section: { gap: 2 },
  sectionTitle: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
    marginBottom: 6,
    paddingHorizontal: 4,
  },

  // Settings rows
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  rowLabelLocked: { color: colors.inkTertiary },

  // Sign out
  signOut: { alignItems: 'center', paddingVertical: 8 },
  signOutText: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: colors.error,
  },
  avatarModal: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarModalClose: {
    position: 'absolute',
    top: 56,
    right: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    padding: 6,
    zIndex: 10,
  },
  avatarModalImage: {
    width: '100%',
    height: '100%',
  },

  // Avatar action sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bg,
    paddingBottom: 40,
    paddingTop: 12,
  },
  sheetHandle: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetRow: {
    paddingVertical: 16,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  sheetRowLabel: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  sheetRowLabelMuted: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.inkTertiary,
  },
  sheetDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginHorizontal: 24,
  },
})
