import { supabase } from '@/lib/supabase'
import { Profile } from '@/types/database'

export const authService = {
  async signUp(email: string, password: string, displayName: string) {
    const redirectTo = 'echois://auth/callback'
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: displayName },
        emailRedirectTo: redirectTo,
      },
    })
    if (error) throw error
    
    // Supabase email enumeration protection returns success but with an empty identities array
    // if the email is already registered. We can detect this and throw a friendly error.
    if (data?.user?.identities && data.user.identities.length === 0) {
      throw new Error('User already registered')
    }

    return data
  },

  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  async getGoogleOAuthUrl(redirectTo: string): Promise<string> {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    })
    if (error) throw error
    if (!data.url) throw new Error('No OAuth URL returned')
    return data.url
  },

  async setSessionFromUrl(url: string): Promise<void> {
    // PKCE flow (Supabase default for mobile): callback has ?code= query param
    const urlObj = new URL(url)
    const code = urlObj.searchParams.get('code')
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(url)
      if (error) throw error
      return
    }

    // Implicit flow fallback: tokens in URL fragment (#access_token=...)
    const fragment = url.split('#')[1] ?? ''
    const params = Object.fromEntries(new URLSearchParams(fragment))
    const { access_token, refresh_token } = params
    if (!access_token || !refresh_token) {
      throw new Error('OAuth callback contained no tokens')
    }
    const { error } = await supabase.auth.setSession({ access_token, refresh_token })
    if (error) throw error
  },

  async sendPasswordReset(email: string) {
    const redirectTo = 'echois://auth/callback?type=recovery'
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      // https:// so Universal Links opens the app directly from email in production
      // custom scheme in dev to bypass Universal Link verification
      // app/auth/callback.tsx handles type=recovery → navigates to reset-password
      redirectTo,
    })
    if (error) throw error
  },

  async signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },

  async getSession() {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    return data.session
  },

  async getProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    if (error) throw error
    // Trigger may not have finished yet — retry once after a short delay
    if (!data) {
      await new Promise((r) => setTimeout(r, 1500))
      const { data: retry, error: retryError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()
      if (retryError) throw retryError
      return retry  // null if still not found — caller handles this
    }
    return data
  },

  async updateProfile(userId: string, updates: Partial<Profile>) {
    const { data, error } = await supabase
      .from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() } as any)
      .eq('id', userId)
      .select()
      .single()
    if (error) throw error
    return data
  },

  async completeOnboarding(
    userId: string,
    answers: {
      display_name?: string
      motivation?: string
      capture_style?: Profile['capture_style']
      reminder_freq?: Profile['reminder_freq']
      journal_seed?: string
      subjects?: string[]
      birthday?: string | null
    }
  ) {
    const { data, error } = await supabase
      .from('profiles')
      .upsert({ id: userId, ...answers, updated_at: new Date().toISOString() } as any)
      .select()
      .single()
    if (error) throw error
    return data
  },

  async markOnboardingComplete(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .update({ onboarding_complete: true, updated_at: new Date().toISOString() } as any)
      .eq('id', userId)
      .select()
      .single()
    if (error) throw error
    return data
  },

  async changePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  },

  async deleteAccount() {
    const { error } = await supabase.functions.invoke('delete-account')
    if (error) {
      const body = await (error as any).context?.text?.().catch(() => null)
      throw new Error(body || error.message)
    }
  },

  async savePushToken(userId: string, token: string) {
    const { error } = await supabase
      .from('profiles')
      .update({ expo_push_token: token })
      .eq('id', userId)
    if (error) throw error
  },

  async activateTrial(): Promise<any> {
    const { data, error } = await (supabase as any).rpc('activate_trial')
    if (error) throw error
    return data
  },

  async getSubscription(userId: string) {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw error
    // Return a default free subscription if the trigger hasn't run yet
    return data ?? {
      id: '',
      user_id: userId,
      tier: 'free',
      status: 'active',
      stripe_customer_id: null,
      stripe_subscription_id: null,
      current_period_end: null,
      promo_ends_at: null,
      created_at: null,
      updated_at: null,
      rc_app_user_id: null,
      trial_ends_at: null,
    }
  },
}
