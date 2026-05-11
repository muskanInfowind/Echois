import { useState } from 'react'
import { Alert } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import { makeRedirectUri } from 'expo-auth-session'
import { authService } from '@/services/auth.service'

// Stable redirect URI — computed once at module load, not per render
const redirectUri = makeRedirectUri({ scheme: 'echois', path: 'auth/callback' })

export function useGoogleAuth() {
  const [isLoading, setIsLoading] = useState(false)

  async function signInWithGoogle() {
    setIsLoading(true)
    // Safety valve — clear spinner after 15s no matter what
    const timeout = setTimeout(() => setIsLoading(false), 15000)
    try {
      const url = await authService.getGoogleOAuthUrl(redirectUri)
      const result = await WebBrowser.openAuthSessionAsync(url, redirectUri)

      if (result.type === 'cancel' || result.type === 'dismiss') {
        // User closed the browser or the redirect wasn't intercepted.
        // Most common cause: echois://auth/callback not in Supabase allowed redirect URLs.
        Alert.alert('Sign in cancelled', 'Google sign in was not completed. If this keeps happening, please use email sign in.')
        return
      }

      if (result.type === 'success') {
        await authService.setSessionFromUrl(result.url)
        // onAuthStateChange in useAuthListener handles routing automatically
      }
    } catch (err: any) {
      Alert.alert('Google sign in failed', err?.message ?? 'Please try again.')
    } finally {
      clearTimeout(timeout)
      setIsLoading(false)
    }
  }

  return { signInWithGoogle, isLoading }
}
