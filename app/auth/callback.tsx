import { useEffect } from 'react'
import { View, ActivityIndicator, Alert } from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '@/lib/supabase'
import { authService } from '@/services/auth.service'
import { colors } from '@/lib/theme'

/**
 * Handles deep link callbacks from Supabase auth emails:
 * - Email confirmation (PKCE): https://echois.app/auth/callback?code=...
 * - Password reset (PKCE):     https://echois.app/auth/callback?code=...&type=recovery
 * - Password reset (legacy):   echois://auth/callback?type=recovery&access_token=...&refresh_token=...
 */
export default function AuthCallbackScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<Record<string, string>>()
  const type = params.type
  const code = params.code
  const accessToken = params.access_token
  const refreshToken = params.refresh_token

  useEffect(() => {
    async function handle() {
      // PKCE flow — code param present (email confirmation + password reset from email)
      if (code) {
        try {
          const { error } = await supabase.auth.exchangeCodeForSession(
            `https://echois.app/auth/callback?${new URLSearchParams(params as Record<string, string>).toString()}`
          )
          if (error) throw error

          if (type === 'recovery') {
            router.replace('/(auth)/reset-password')
          } else {
            // Email confirmed — check if onboarding is complete and route accordingly
            const { data: { session: confirmedSession } } = await supabase.auth.getSession()
            if (confirmedSession?.user) {
              const profile = await authService.getProfile(confirmedSession.user.id).catch(() => null)
              if (profile?.onboarding_complete) {
                router.replace('/(app)/feed')
              } else {
                router.replace('/(auth)/onboarding/questions' as any)
              }
            } else {
              router.replace('/(auth)/onboarding/questions' as any)
            }
          }
        } catch {
          Alert.alert('Link expired', 'This link has expired or already been used. Please try again.', [
            { text: 'OK', onPress: () => router.replace('/(auth)/landing') },
          ])
        }
        return
      }

      // Legacy token flow — password reset with access_token in params
      if (type === 'recovery' && accessToken) {
        if (!refreshToken) {
          Alert.alert('Invalid link', 'This password reset link is invalid. Please request a new one.', [
            { text: 'OK', onPress: () => router.replace('/(auth)/forgot-password') },
          ])
          return
        }

        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        })

        if (error) {
          Alert.alert('Link expired', 'This reset link has expired. Please request a new one.', [
            { text: 'OK', onPress: () => router.replace('/(auth)/forgot-password') },
          ])
          return
        }

        router.replace('/(auth)/reset-password')
        return
      }

      // Fallback — go to feed if logged in, landing if not
      try {
        const { data: { session } } = await supabase.auth.getSession()
        router.replace(session ? '/(app)/feed' : '/(auth)/landing')
      } catch {
        router.replace('/(auth)/landing')
      }
    }

    handle()
  }, [type, code, accessToken, refreshToken])

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
      <ActivityIndicator size="large" color={colors.ink} />
    </View>
  )
}
