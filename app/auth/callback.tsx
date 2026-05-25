import { useEffect } from 'react'
import { View, ActivityIndicator, Alert } from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import * as Linking from 'expo-linking'
import { supabase } from '@/lib/supabase'
import { authService } from '@/services/auth.service'
import { colors } from '@/lib/theme'

function parseHashFragment(url: string | null): Record<string, string> {
  if (!url) return {}
  const hashIndex = url.indexOf('#')
  if (hashIndex === -1) return {}
  
  const hashString = url.substring(hashIndex + 1)
  const params: Record<string, string> = {}
  
  hashString.split('&').forEach(pair => {
    const [key, val] = pair.split('=')
    if (key) {
      params[key] = decodeURIComponent(val || '')
    }
  })
  
  return params
}

export default function AuthCallbackScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<Record<string, string>>()
  const url = Linking.useURL()

  useEffect(() => {
    async function handle() {
      let currentUrl = url
      console.log('[AuthCallback] handle() starting')
      console.log('[AuthCallback] useLocalSearchParams:', JSON.stringify(params))
      console.log('[AuthCallback] currentUrl:', currentUrl)

      let type = params.type
      let code = params.code
      let accessToken = params.access_token
      let refreshToken = params.refresh_token

      if (!currentUrl && type === 'recovery' && !code && !accessToken) {
        console.log('[AuthCallback] Waiting for Linking.useURL() to populate...')
        return // Let the component re-render when useURL resolves
      }

      // Check if tokens are in the hash fragment instead (Implicit Flow)
      if (currentUrl && currentUrl.includes('#')) {
        const hashParams = parseHashFragment(currentUrl)
        console.log('[AuthCallback] Parsed hash params:', JSON.stringify(hashParams))
        if (hashParams.type) type = hashParams.type
        if (hashParams.code) code = hashParams.code
        if (hashParams.access_token) accessToken = hashParams.access_token
        if (hashParams.refresh_token) refreshToken = hashParams.refresh_token
      }

      console.log(`[AuthCallback] Final values -> type: ${type} | code: ${code ? 'PRESENT' : 'NULL'} | accessToken: ${accessToken ? 'PRESENT' : 'NULL'}`)

      // PKCE flow — code param present (email confirmation + password reset from email)
      if (code) {
        console.log('[AuthCallback] PKCE flow detected, code present')
        try {
          console.log('[AuthCallback] exchangeCodeForSession with code')
          const { error } = await supabase.auth.exchangeCodeForSession(code)
          if (error) {
            console.log('[AuthCallback] exchangeCodeForSession error:', error.message)
            throw error
          }
          console.log('[AuthCallback] exchangeCodeForSession SUCCESS')

          if (type === 'recovery') {
            console.log('[AuthCallback] → navigating to reset-password')
            router.replace('/(auth)/reset-password')
          } else {
            console.log('[AuthCallback] → not recovery, checking onboarding...')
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
        } catch (err: any) {
          console.log('[AuthCallback] PKCE catch block:', err?.message)
          Alert.alert('Link expired', 'This link has expired or already been used. Please try again.', [
            { text: 'OK', onPress: () => router.replace('/(auth)/landing') },
          ])
        }
        return
      }

      // Legacy token flow / Implicit flow — password reset with access_token in hash or query
      if (type === 'recovery' && accessToken) {
        console.log('[AuthCallback] Token flow detected (access_token present)')
        if (!refreshToken) {
          Alert.alert('Invalid link', 'This password reset link is invalid. Please request a new one.', [
            { text: 'OK', onPress: () => router.replace('/(auth)/forgot-password') },
          ])
          return
        }

        console.log('[AuthCallback] setting session from tokens...')
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        })

        if (error) {
          console.log('[AuthCallback] setSession error:', error.message)
          Alert.alert('Link expired', 'This reset link has expired. Please request a new one.', [
            { text: 'OK', onPress: () => router.replace('/(auth)/forgot-password') },
          ])
          return
        }

        console.log('[AuthCallback] setSession SUCCESS, redirecting to reset-password')
        router.replace('/(auth)/reset-password')
        return
      }

      console.log('[AuthCallback] Fallback — no code, no recovery token')
      try {
        const { data: { session } } = await supabase.auth.getSession()
        router.replace(session ? '/(app)/feed' : '/(auth)/landing')
      } catch {
        router.replace('/(auth)/landing')
      }
    }

    handle()
  }, [params, url])

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
      <ActivityIndicator size="large" color={colors.ink} />
    </View>
  )
}
