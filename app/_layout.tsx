import React, { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { Stack, useRouter, useSegments } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import * as SplashScreen from 'expo-splash-screen'
import * as Notifications from 'expo-notifications'
import * as Sentry from '@sentry/react-native'
import { isExpoGo } from '../src/lib/platform'
import Purchases, { LOG_LEVEL } from 'react-native-purchases'

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  enabled: !__DEV__,
})

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})
import {
  useFonts,
  Fraunces_400Regular_Italic,
  Fraunces_600SemiBold,
  Fraunces_700Bold,
  Fraunces_700Bold_Italic,
} from '@expo-google-fonts/fraunces'
import {
  DMSans_300Light,
  DMSans_400Regular,
  DMSans_500Medium,
} from '@expo-google-fonts/dm-sans'
import { useAuthStore } from '@/store/auth.store'
import { useAuthListener } from '@/hooks/useAuth'

SplashScreen.preventAutoHideAsync()

// Configure RevenueCat on module load (before any render)
if (Platform.OS !== 'web' && !isExpoGo) {
  const _rcKey = Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_RC_IOS_KEY
    : process.env.EXPO_PUBLIC_RC_ANDROID_KEY
  console.log(`[RC Init] Platform: ${Platform.OS} | Key present: ${!!_rcKey} | Key prefix: ${_rcKey?.substring(0, 10) ?? 'MISSING'}`)
  if (_rcKey) {
    Purchases.configure({ apiKey: _rcKey })
    Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN)
    console.log('[RC Init] RevenueCat configured successfully')
  } else {
    console.error('[RC Init] ❌ RevenueCat API key is MISSING. EXPO_PUBLIC_RC_ANDROID_KEY / EXPO_PUBLIC_RC_IOS_KEY not set in this build.')
  }
}

export default Sentry.wrap(function RootLayout() {
  useAuthListener()

  const notificationListener = useRef<Notifications.Subscription | null>(null)

  const [fontsLoaded, fontError] = useFonts({
    Fraunces_400Regular_Italic,
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    Fraunces_700Bold_Italic,
    DMSans_300Light,
    DMSans_400Regular,
    DMSans_500Medium,
  })

  const { session, profile, isLoading, pendingInviteToken, setPendingInviteToken } = useAuthStore()
  const router = useRouter()
  const segments = useSegments()

  // useLastNotificationResponse handles all notification clicks (both cold and warm starts)
  const lastNotificationResponse = Notifications.useLastNotificationResponse()
  const processedNotificationId = useRef<string | null>(null)

  useEffect(() => {
    if (!ready || !session || !profile?.onboarding_complete || segments[0] !== '(app)') return
    if (lastNotificationResponse) {
      const responseId = lastNotificationResponse.notification.request.identifier
      if (processedNotificationId.current === responseId) return
      
      processedNotificationId.current = responseId
      const data = lastNotificationResponse.notification.request.content.data
      const promptBody = data?.promptBody as string | undefined
      const entryId = data?.entryId as string | undefined

      if (promptBody) {
        setTimeout(() => {
          router.push({ pathname: '/(app)/create', params: { promptBody } } as any)
        }, 100)
      } else if (entryId) {
        setTimeout(() => {
          router.push({ pathname: '/(app)/feed/[id]', params: { id: entryId } } as any)
        }, 100)
      }
    }
  }, [lastNotificationResponse, ready, session, profile?.onboarding_complete, router, segments])

  const ready = (fontsLoaded || !!fontError) && !isLoading

  useEffect(() => {
    console.log('RootLayout state:', { fontsLoaded, fontError, isLoading, ready })
  }, [fontsLoaded, fontError, isLoading, ready])

  // Identify / de-identify user in RevenueCat when session changes
  useEffect(() => {
    if (Platform.OS === 'web' || isExpoGo) return
    if (session?.user?.id) {
      Purchases.logIn(session.user.id).catch(() => { })
    } else {
      // Only log out if currently identified — logOut() throws if already anonymous
      Purchases.getCustomerInfo()
        .then((info) => {
          if (!info.originalAppUserId.startsWith('$RCAnonymousID:')) {
            return Purchases.logOut()
          }
        })
        .catch(() => { })
    }
  }, [session?.user?.id])

  useEffect(() => {
    if (!ready) return
    SplashScreen.hideAsync()

    const inAuthGroup = segments[0] === '(auth)'
    // auth/callback is handling its own navigation — don't override it
    const inCallbackFlow = segments[0] === 'auth'
    const inResetPasswordFlow = segments[0] === '(auth)' && segments[1] === 'reset-password'

    console.log('[RootLayout] routing guard:', {
      segments: segments.join('/'),
      inAuthGroup,
      inCallbackFlow,
      inResetPasswordFlow,
      hasSession: !!session,
      hasProfile: !!profile,
      onboardingComplete: profile?.onboarding_complete,
    })

    if (inResetPasswordFlow) {
      console.log('[RootLayout] → on reset-password, standing down')
      return
    }

    if (!session) {
      if (!inAuthGroup && !inCallbackFlow) {
        console.log('[RootLayout] → no session, redirecting to landing')
        router.replace('/(auth)/landing')
      }
      return
    }

    // Session exists but profile failed to load — send to onboarding as safe fallback
    if (!profile) {
      if (!inAuthGroup && !inCallbackFlow) {
        console.log('[RootLayout] → session but no profile, redirecting to onboarding')
        router.replace('/(auth)/onboarding/questions')
      }
      return
    }

    const onOnboarding = segments[0] === '(auth)' && segments[1] === 'onboarding'
    if (!profile.onboarding_complete && !onOnboarding) {
      if (profile.motivation) {
        console.log('[RootLayout] → onboarding incomplete but questions answered, redirecting to paywall')
        router.replace('/(auth)/onboarding/paywall')
      } else {
        console.log('[RootLayout] → onboarding incomplete, redirecting to questions')
        router.replace('/(auth)/onboarding/questions')
      }
    } else if (profile.onboarding_complete && inAuthGroup && !onOnboarding) {
      if (pendingInviteToken) {
        console.log('[RootLayout] → onboarding complete + inAuthGroup, redirecting to invite')
        router.replace({ pathname: '/invite/[token]', params: { token: pendingInviteToken } } as any)
      } else {
        console.log('[RootLayout] → onboarding complete + inAuthGroup, redirecting to feed')
        router.replace('/(app)/feed')
      }
    }
  }, [ready, session, profile, segments, pendingInviteToken])

  // Splash screen stays up until fonts + auth are ready
  if (!ready) return null

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
        <Stack.Screen name="invite/[token]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
      </Stack>
    </GestureHandlerRootView>
  )
});
