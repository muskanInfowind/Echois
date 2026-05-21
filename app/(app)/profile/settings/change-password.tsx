import { useState, useRef, useEffect } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Ionicons } from '@expo/vector-icons'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { authService } from '@/services/auth.service'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/auth.store'
import { colors, fonts, spacing } from '@/lib/theme'

const schema = z.object({
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[a-zA-Z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
})
type FormData = z.infer<typeof schema>

export default function ChangePasswordScreen() {
  const router = useRouter()
  const { user } = useAuthStore()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [done, setDone] = useState(false)
  const doneRef = useRef(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  })

  // Supabase fires USER_UPDATED before the updateUser() Promise resolves in some cases.
  // Listen for it directly so success is never missed.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'USER_UPDATED' && isLoading) {
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        doneRef.current = true
        setDone(true)
        setIsLoading(false)
      }
    })
    return () => subscription.unsubscribe()
  }, [isLoading])

  async function onSubmit(data: FormData) {
    if (data.password !== data.confirmPassword) {
      Alert.alert("Passwords don't match", 'Please make sure both passwords are the same.')
      return
    }
    setIsLoading(true)

    // Safety timeout — if neither the Promise nor USER_UPDATED resolves in 15s, bail
    timeoutRef.current = setTimeout(() => {
      if (!doneRef.current) {
        setIsLoading(false)
        Alert.alert('Something went wrong', 'The request timed out. If your password was updated, please sign in to confirm.')
      }
    }, 15000)

    try {
      await authService.changePassword(data.password)
      // Promise resolved normally
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      if (!doneRef.current) {
        doneRef.current = true
        setDone(true)
        setIsLoading(false)
      }
    } catch (err: any) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      if (!doneRef.current) {
        setIsLoading(false)
        Alert.alert('Could not update password', err?.message ?? 'Please try again.')
      }
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>Change Password</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {(done || doneRef.current) ? (
            <View style={styles.doneBlock}>
              <Ionicons name="checkmark-circle-outline" size={32} color={colors.ink} style={styles.doneIcon} />
              <View style={styles.doneRule} />
              <Text style={styles.doneHeadline}>Password updated.</Text>
              <Text style={styles.doneSub}>Your new password is active.</Text>
              <Button label="Back to Settings." onPress={() => router.back()} />
            </View>
          ) : (
            <>
              <View style={styles.emailRow}>
                <Text style={styles.emailLabel}>Your email</Text>
                <Text style={styles.emailValue}>{user?.email ?? '—'}</Text>
              </View>
              <Text style={styles.desc}>
                Choose a new password for your Echois account.
              </Text>
              <View style={styles.form}>
                <Controller
                  control={control}
                  name="password"
                  render={({ field: { onChange, value } }) => (
                    <Input
                      label="New password"
                      value={value}
                      onChangeText={onChange}
                      secureTextEntry={!showPassword}
                      autoComplete="new-password"
                      error={errors.password?.message}
                      rightAccessory={
                        <TouchableOpacity onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                          <Ionicons
                            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                            size={20}
                            color={colors.inkTertiary}
                          />
                        </TouchableOpacity>
                      }
                    />
                  )}
                />
                <Controller
                  control={control}
                  name="confirmPassword"
                  render={({ field: { onChange, value } }) => (
                    <Input
                      label="Confirm new password"
                      value={value}
                      onChangeText={onChange}
                      secureTextEntry={!showConfirm}
                      autoComplete="new-password"
                      error={errors.confirmPassword?.message}
                      rightAccessory={
                        <TouchableOpacity onPress={() => setShowConfirm((v) => !v)} hitSlop={8}>
                          <Ionicons
                            name={showConfirm ? 'eye-outline' : 'eye-off-outline'}
                            size={20}
                            color={colors.inkTertiary}
                          />
                        </TouchableOpacity>
                      }
                    />
                  )}
                />
                <Button label="Update Password" onPress={handleSubmit(onSubmit)} isLoading={isLoading} />
              </View>
            </>
          )}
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
  content: {
    padding: spacing.md,
    gap: 24,
    paddingBottom: 56,
  },
  emailRow: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  emailLabel: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },
  emailValue: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  desc: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
    lineHeight: 22,
  },
  form: { gap: spacing.md },
  doneBlock: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    gap: spacing.sm,
  },
  doneIcon: { opacity: 0.35, marginBottom: 8 },
  doneRule: {
    width: 28,
    height: 1.5,
    backgroundColor: colors.terracotta,
    marginBottom: 8,
  },
  doneHeadline: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  doneSub: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.md,
  },
})
