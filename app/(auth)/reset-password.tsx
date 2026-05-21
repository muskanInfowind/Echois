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
import { supabase } from '@/lib/supabase'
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

export default function ResetPasswordScreen() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [done, setDone] = useState(false)

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  })

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) router.replace('/(auth)/forgot-password')
    })
  }, [])

  async function onSubmit({ password }: FormData) {
    setIsLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setDone(true)
    } catch (err: any) {
      Alert.alert('Could not reset password', err?.message ?? 'Please try again.')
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
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity style={styles.backRow} onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </TouchableOpacity>

          <View style={styles.content}>
            <Image source={require('../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
            <Text style={styles.heading}>New password.</Text>

            {done ? (
              <View style={styles.doneBlock}>
                <Ionicons name="checkmark-circle-outline" size={32} color={colors.ink} style={{ opacity: 0.35, marginBottom: 16 }} />
                <Text style={styles.doneHeadline}>Password updated.</Text>
                <Text style={styles.doneSub}>You can now sign in with your new password.</Text>
                <Button label="Sign in." onPress={() => router.replace('/(auth)/login')} />
              </View>
            ) : (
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
                <Button label="Set new password." onPress={handleSubmit(onSubmit)} isLoading={isLoading} />
              </View>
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
  form: { gap: spacing.md, marginTop: spacing.sm },
  doneBlock: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    gap: spacing.sm,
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
