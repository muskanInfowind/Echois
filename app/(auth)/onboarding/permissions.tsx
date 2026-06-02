import { useState } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform, PermissionsAndroid } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Camera } from 'expo-camera'
import { Audio } from 'expo-av'
import * as ImagePicker from 'expo-image-picker'
import * as Notifications from 'expo-notifications'
import * as Location from 'expo-location'
import Constants from 'expo-constants'
import { Ionicons } from '@expo/vector-icons'
import { authService } from '@/services/auth.service'
import { useAuthStore } from '@/store/auth.store'
import { Button } from '@/components/ui/Button'
import { colors, fonts, spacing, radius } from '@/lib/theme'

type PermissionKey = 'camera' | 'photos' | 'microphone' | 'notifications' | 'location'

const PERMISSIONS: { key: PermissionKey; icon: string; label: string; description: string }[] = [
  { key: 'camera', icon: 'camera-outline', label: 'Camera', description: 'Capture in real-time.' },
  { key: 'photos', icon: 'images-outline', label: 'Photos and Videos', description: 'Choose from your existing library.' },
  { key: 'microphone', icon: 'mic-outline', label: 'Microphone', description: 'Record voice memos.' },
  { key: 'notifications', icon: 'notifications-outline', label: 'Notifications', description: 'Gentle reminders to document.' },
  { key: 'location', icon: 'location-outline', label: 'Location', description: 'Where the memories were made.' },
]

export default function PermissionsScreen() {
  const router = useRouter()
  const { user } = useAuthStore()
  const [enabled, setEnabled] = useState<Record<PermissionKey, boolean>>({
    camera: false,
    photos: false,
    microphone: false,
    notifications: false,
    location: false,
  })

  function toggle(key: PermissionKey) {
    setEnabled((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  async function onContinue() {
    if (enabled.camera) await Camera.requestCameraPermissionsAsync()
    if (enabled.photos) {
      if (Platform.OS === 'android' && (Platform.Version as number) >= 33) {
        await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES,
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO,
        ])
      } else {
        await ImagePicker.requestMediaLibraryPermissionsAsync()
      }
    }
    if (enabled.microphone) {
      await Audio.requestPermissionsAsync()
      if (Platform.OS === 'android' && (Platform.Version as number) >= 33) {
        await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO,
        ])
      }
    }
    if (enabled.notifications) {
      try {
        const { status } = await Notifications.requestPermissionsAsync()
        if (status === 'granted' && user) {
          const projectId = Constants.expoConfig?.extra?.eas?.projectId
          const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)
          await authService.savePushToken(user.id, token.data)
        }
      } catch (err) {
        console.warn('Push notification token retrieval failed:', err)
      }
    }
    if (enabled.location) await Location.requestForegroundPermissionsAsync()
    router.replace('/(auth)/onboarding/thank-you' as any)
  }

  function skipAll() {
    router.replace('/(auth)/onboarding/thank-you' as any)
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.title}>A few ways Echois{'\n'}helps document your story...</Text>
          <Text style={styles.subtitle}>
            Tap to toggle. You can change these anytime in Settings.
          </Text>
        </View>

        <View style={styles.list}>
          {PERMISSIONS.map((p) => (
            <TouchableOpacity
              key={p.key}
              style={[styles.row, enabled[p.key] && styles.rowEnabled]}
              onPress={() => toggle(p.key)}
              activeOpacity={0.7}
            >
              <View style={[styles.iconWrap, enabled[p.key] && styles.iconWrapEnabled]}>
                <Ionicons name={p.icon as any} size={22} color={enabled[p.key] ? colors.surface : colors.inkTertiary} />
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowLabel, !enabled[p.key] && styles.rowLabelDisabled]}>{p.label}</Text>
                <Text style={styles.rowDesc}>{p.description}</Text>
              </View>
              <View style={[styles.toggle, enabled[p.key] && styles.toggleOn]}>
                <Ionicons
                  name={enabled[p.key] ? 'checkmark' : 'close'}
                  size={14}
                  color={enabled[p.key] ? colors.surface : colors.inkTertiary}
                />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.actions}>
          <Button label="Continue" onPress={onContinue} />
          <TouchableOpacity onPress={skipAll}>
            <Text style={styles.skip}>Skip all</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: spacing.xl,
    justifyContent: 'space-between',
  },
  header: { gap: spacing.sm },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.ink,
    lineHeight: 40,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
    lineHeight: 22,
  },
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowEnabled: {
    borderColor: colors.ink,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapEnabled: {
    backgroundColor: colors.ink,
  },
  rowText: { flex: 1 },
  rowLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.ink,
  },
  rowLabelDisabled: { color: colors.inkTertiary },
  rowDesc: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 2,
  },
  toggle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleOn: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  actions: { gap: spacing.md, alignItems: 'center' },
  skip: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkTertiary,
  },
})
