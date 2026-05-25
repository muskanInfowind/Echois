import { useEffect } from 'react'
import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import Constants from 'expo-constants'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/auth.store'
import { useJournalStore } from '@/store/journal.store'
import { authService } from '@/services/auth.service'
import { journalService } from '@/services/journal.service'
import { notificationScheduler } from '@/services/notificationScheduler'

// Validates that the auth user still exists server-side.
// Signs out if: server confirms user is gone (no error), or a 4xx auth error (deleted/invalid JWT).
// Never signs out on network errors — the session may still be valid.
async function clearStaleSession() {
  try {
    const { data: { user }, error } = await supabase.auth.getUser()
    if (!user) {
      const isAuthError = error && (error as any).status >= 400 && (error as any).status < 500
      if (!error || isAuthError) supabase.auth.signOut().catch(() => {})
    }
  } catch {
    // Network error — do not sign out. The session may still be valid.
  }
}

async function registerPushToken(userId: string) {
  if (Platform.OS === 'web') return
  try {
    const { status } = await Notifications.requestPermissionsAsync()
    if (status !== 'granted') return
    const projectId = Constants.expoConfig?.extra?.eas?.projectId
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)
    await authService.savePushToken(userId, token)
  } catch (err) {
    if (__DEV__) console.warn('Push token registration failed:', err)
    // Non-fatal — push token registration failure should not block the app
  }
}

/**
 * Bootstraps the auth session on app launch and listens for auth state changes.
 * Call once at the root layout level.
 */
export function useAuthListener() {
  const { setSession, setProfile, setSubscription, setLoading, reset } = useAuthStore()
  const { reset: resetJournal, setJournal, setRole, setMemberJournals } = useJournalStore()

  useEffect(() => {
    // Restore existing session
    const authTimeout = setTimeout(() => {
      console.log('Auth timeout reached, unblocking UI')
      setLoading(false)
    }, 5000)

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      clearTimeout(authTimeout)
      setSession(session)
      if (session?.user) {
        await loadUserData(session.user.id)
        registerPushToken(session.user.id)
      }
      setLoading(false)
    }).catch(() => {
      clearTimeout(authTimeout)
      // getSession itself failed — unblock the UI
      setLoading(false)
    })

    // Listen for auth state changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session)
        if (session?.user) {
          // TOKEN_REFRESHED only rotates the JWT — profile/journal data hasn't changed.
          // Re-running loadUserData on every refresh risks clearing state on a network hiccup.
          if (event !== 'TOKEN_REFRESHED') {
            await loadUserData(session.user.id)
          }
          if (event === 'SIGNED_IN') registerPushToken(session.user.id)
        } else if (event === 'SIGNED_OUT') {
          // Only reset on explicit sign-out, not on INITIAL_SESSION with no user
          reset()
          resetJournal()
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  async function loadUserData(userId: string) {
    try {
      const loadTimeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('load_timeout')), 8000)
      )
      const [profile, sub, { journal, role: journalRole }, memberJournals] = await Promise.race([
        Promise.all([
          authService.getProfile(userId),
          authService.getSubscription(userId),
          journalService.getOrCreateJournal(userId),
          journalService.getMemberJournals(userId),
        ]),
        loadTimeout,
      ])
      setProfile(profile)
      setSubscription(sub)
      setJournal(journal)
      setRole(journalRole)
      setMemberJournals(memberJournals)
      // Restore scheduled reminders in case OS cleared them (reinstall, etc.)
      if (profile?.reminder_freq) {
        notificationScheduler.scheduleReminders(profile.reminder_freq as 'daily' | 'weekly').catch(() => {})
      }
      // Profile missing after successful load = user deleted from DB but JWT still cached
      if (!profile) clearStaleSession()
    } catch (err: any) {
      if (__DEV__) console.error('Failed to load user data:', err)
      // If we already have a profile loaded, preserve it — a transient network error
      // or timeout should not destroy an established session and throw the user into onboarding.
      const hasExistingProfile = !!useAuthStore.getState().profile
      if (!hasExistingProfile) {
        // First-ever load failed — clear state so routing falls to a safe default
        setProfile(null)
        setSubscription(null)
        setJournal(null)
        setRole(null)
        setMemberJournals([])
        // Only check stale session on a fresh load failure, not on transient errors
        clearStaleSession()
      }
    }
  }
}

