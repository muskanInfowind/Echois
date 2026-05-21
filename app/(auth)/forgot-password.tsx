import { useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  KeyboardAvoidingView, Platform, ScrollView,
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
})
type FormData = z.infer<typeof schema>

export default function ForgotPasswordScreen() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [sent, setSent] = useState(false)

  const { control, handleSubmit, formState: { errors }, getValues } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
    },
  })

  async function onSubmit({ email }: FormData) {
    setIsLoading(true)
    try {
      await authService.sendPasswordReset(email)
      setSent(true)
    } catch (err: any) {
      const msg = (err?.message ?? '').toLowerCase()
      if (msg.includes('network') || msg.includes('fetch') || msg.includes('timeout')) {
        // Real network failure — tell the user
        Alert.alert('Connection error', 'Please check your connection and try again.')
        return
      }
      // All other errors (including email-not-found): show success for security
      setSent(true)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Back */}
          <TouchableOpacity style={styles.backRow} onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </TouchableOpacity>

          <View style={styles.content}>
            <Image source={require('../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
            <Text style={styles.heading}>Reset password.</Text>

            {sent ? (
              <View style={styles.sentBlock}>
                <Ionicons name="mail-outline" size={32} color={colors.ink} style={{ opacity: 0.35, marginBottom: 16 }} />
                <Text style={styles.sentHeadline}>Check your inbox.</Text>
                <Text style={styles.sentBody}>
                  If an account exists for {getValues('email')}, you'll receive a reset link shortly.
                </Text>
                <Button
                  label="Back to sign in."
                  onPress={() => router.replace('/(auth)/login')}
                />
              </View>
            ) : (
              <>
                <Text style={styles.sub}>
                  Enter the email address you used to sign up and we'll send you a reset link.
                </Text>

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
                  <Button
                    label="Send reset link."
                    onPress={handleSubmit(onSubmit)}
                    isLoading={isLoading}
                  />
                </View>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: spacing.xxl },

  backRow: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },

  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    gap: spacing.md,
  },

  logo: {
    width: 128,
    height: 128,
    marginBottom: 4,
  },

  heading: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.3,
    marginBottom: spacing.xs,
  },

  sub: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkSecondary,
    lineHeight: 22,
  },

  form: { gap: spacing.md, marginTop: spacing.sm },

  // Sent state
  sentBlock: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    gap: spacing.sm,
  },
  sentHeadline: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  sentBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.md,
  },
})
