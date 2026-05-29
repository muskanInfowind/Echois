import { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Ionicons } from '@expo/vector-icons'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { authService } from '@/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'

const schema = z.object({
  displayName: z.string().trim()
    .min(3, 'Name must be at least 3 characters')
    .regex(/^[a-zA-Z\s]+$/, 'Name must not contain numbers or special characters'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^a-zA-Z0-9]/, 'Password must contain at least one special character'),
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
})
type FormData = z.infer<typeof schema>

export default function SignupScreen() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const { control, handleSubmit, watch, trigger, clearErrors, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  })
  const confirmPasswordValue = watch('confirmPassword')
  useEffect(() => {
    if (!confirmPasswordValue) return
    // Clear any error immediately when user starts typing, then re-validate after a pause
    clearErrors('confirmPassword')
    const timer = setTimeout(() => { trigger('confirmPassword') }, 1000)
    return () => clearTimeout(timer)
  }, [confirmPasswordValue])

  async function onSubmit(data: FormData) {
    setIsLoading(true)
    try {
      const result = await authService.signUp(data.email, data.password, data.displayName)
      // If email confirmation is required, session will be null — show message
      if (!result.session) {
        Alert.alert(
          'Check your inbox.',
          `We sent a confirmation link to ${data.email}. Tap it and you'll be taken straight into Echois.`,
          [{ text: 'Got it' }]
        )
        return
      }
      // If confirmation is disabled, onAuthStateChange handles routing to onboarding
    } catch (err: any) {
      const msg = err.message ?? ''
      if (msg.toLowerCase().includes('already registered') || msg.toLowerCase().includes('already exists')) {
        Alert.alert(
          'Hey, we know you!',
          'It looks like an account already exists. Want to sign in instead?',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign In', onPress: () => router.replace('/(auth)/login') },
          ]
        )
      } else {
        Alert.alert('Could not create account', msg || 'Check your connection and try again.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.backRow}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go back">
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Image source={require('../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
            <Text style={styles.tagline}>Your story starts here.</Text>
          </View>

          <View style={styles.form}>
            <Controller
              control={control}
              name="displayName"
              render={({ field: { onChange, value } }) => (
                <Input
                  label="You can call me:"
                  value={value}
                  onChangeText={onChange}
                  autoCapitalize="words"
                  autoComplete="name"
                  error={errors.displayName?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, value } }) => (
                <Input
                  label="Email"
                  value={value}
                  onChangeText={onChange}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  error={errors.email?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, value } }) => (
                <Input
                  label="Password"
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
                  label="Confirm password"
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

            <Button label="Create Account" onPress={handleSubmit(onSubmit)} isLoading={isLoading} />

            <Text style={styles.legal}>
              We will never sell your data or share your memories. Privacy is the whole point.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: 40,
  },
  header: { alignItems: 'center', gap: 4 },
  logo: {
    width: 140,
    height: 140,
  },
  tagline: {
    fontFamily: fonts.serif,
    fontSize: 16,
    color: colors.inkSecondary,
    letterSpacing: 0.1,
  },
  form: { gap: spacing.md },
  legal: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 18,
  },
})
