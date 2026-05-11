import { create } from 'zustand'
import { Session, User } from '@supabase/supabase-js'
import { Profile, Subscription } from '@/types/database'

interface AuthState {
  session: Session | null
  user: User | null
  profile: Profile | null
  subscription: Subscription | null
  isLoading: boolean
  pendingInviteToken: string | null

  setSession: (session: Session | null) => void
  setProfile: (profile: Profile | null) => void
  setSubscription: (subscription: Subscription | null) => void
  setLoading: (loading: boolean) => void
  setPendingInviteToken: (token: string | null) => void
  reset: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  profile: null,
  subscription: null,
  isLoading: false,
  pendingInviteToken: null,

  setSession: (session) =>
    set({ session, user: session?.user ?? null }),

  setProfile: (profile) => set({ profile }),

  setSubscription: (subscription) => set({ subscription }),

  setLoading: (isLoading) => set({ isLoading }),

  setPendingInviteToken: (token) => set({ pendingInviteToken: token }),

  reset: () =>
    set({ session: null, user: null, profile: null, subscription: null, isLoading: false, pendingInviteToken: null }),
}))

// Derived helpers
export const useIsAuthenticated = () => useAuthStore((s) => !!s.session)
export const useCurrentUser = () => useAuthStore((s) => s.user)
export const useProfile = () => useAuthStore((s) => s.profile)
export const useSubscriptionTier = () => useAuthStore((s) => s.subscription?.tier ?? 'free')
export const useIsPlus = () => useAuthStore((s) => s.subscription?.tier === 'plus')
