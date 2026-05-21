import { useState } from 'react'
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
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})
type FormData = z.infer<typeof schema>

export default function LoginScreen() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
      password: '',
    },
  })
  async function onSubmit(data: FormData) {
    setIsLoading(true)
    try {
      await authService.signIn(data.email, data.password)
      // onAuthStateChange in useAuthListener handles routing to feed
    } catch (err: any) {
      const msg = err.message ?? ''
      if (msg.toLowerCase().includes('email not confirmed')) {
        Alert.alert(
          'Check your inbox.',
          'You need to confirm your email before signing in. If you can\'t find it, check your spam folder or try signing up again.',
          [{ text: 'OK' }]
        )
      } else {
        Alert.alert('Hmm, let\'s try that again.', 'Your email and/or password are incorrect.')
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
          <Text style={styles.tagline}>Your story lives here.</Text>
        </View>

        <View style={styles.form}>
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

          <View>
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, value } }) => (
                <Input
                  label="Password"
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry={!showPassword}
                  autoComplete="password"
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
            <TouchableOpacity
              style={styles.forgotRow}
              onPress={() => router.push('/(auth)/forgot-password')}
            >
              <Text style={styles.forgot}>Forgot password?</Text>
            </TouchableOpacity>
          </View>

          <Button label="Sign In" onPress={handleSubmit(onSubmit)} isLoading={isLoading} />

        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Don't have an account? </Text>
          <TouchableOpacity onPress={() => router.push('/(auth)/signup')}>
            <Text style={styles.footerLink}>Create one.</Text>
          </TouchableOpacity>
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
  header: { alignItems: 'center', gap: spacing.sm },
  logo: {
    width: 200,
    height: 200,
  },
  tagline: {
    fontFamily: fonts.serif,
    fontSize: 16,
    color: colors.inkSecondary,
    letterSpacing: 0.1,
  },
  form: { gap: spacing.md },
  forgotRow: { alignItems: 'flex-end', marginTop: 8 },
  forgot: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
  },
  footerLink: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.ink,
  },
})
