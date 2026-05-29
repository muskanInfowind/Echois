import { useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  KeyboardAvoidingView, Platform, ScrollView, TextInput,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { SafeAreaView } from 'react-native-safe-area-context'
import DateTimePicker from '@react-native-community/datetimepicker'
import { colors, fonts, spacing } from '@/lib/theme'
import { useAuthStore } from '@/store/auth.store'
import { authService } from '@/services/auth.service'

const SUBJECTS = [
  'Family',
  'Parenthood',
  'Travel',
  'Food & Cooking',
  'Career',
  'Fitness',
  'Pets',
  'Nature',
  'Friends',
  'Creativity',
]

type Answers = {
  motivation: string[]
  reminder_freq: 'daily' | 'weekly' | 'prompted' | null
}

const TOTAL_STEPS = 4

export default function OnboardingQuestionsScreen() {
  const router = useRouter()
  const { user, setProfile } = useAuthStore()
  const [step, setStep] = useState(1)
  const [answers, setAnswers] = useState<Answers>({
    motivation: [],
    reminder_freq: null,
  })
  const [subjects, setSubjects] = useState<string[]>([])
  const [showOtherInput, setShowOtherInput] = useState(false)
  const [otherText, setOtherText] = useState('')
  const [birthday, setBirthday] = useState<Date | null>(null)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [isFinishing, setIsFinishing] = useState(false)

  function toggleSubject(s: string) {
    setSubjects((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : prev.length < 4 ? [...prev, s] : prev
    )
  }

  function addOtherSubject() {
    const trimmed = otherText.trim()
    if (!trimmed) return
    if (subjects.length < 4) {
      setSubjects((prev) => prev.includes(trimmed) ? prev : [...prev, trimmed])
    }
    setOtherText('')
    setShowOtherInput(false)
  }

  function toggleMotivation(opt: string) {
    setAnswers((prev) => {
      const already = prev.motivation.includes(opt)
      if (already) return { ...prev, motivation: prev.motivation.filter((x) => x !== opt) }
      if (prev.motivation.length >= 2) return prev
      return { ...prev, motivation: [...prev.motivation, opt] }
    })
  }

  function set<K extends keyof Answers>(key: K, value: Answers[K]) {
    setAnswers((prev) => ({ ...prev, [key]: value }))
  }

  function next() {
    if (step === 1 && !answers.motivation.length) return
    if (step === TOTAL_STEPS) {
      finish()
      return
    }
    setStep((s) => s + 1)
  }

  function back() {
    if (step > 1) setStep((s) => s - 1)
    else router.back()
  }

  async function finish() {
    if (!user) return
    setIsFinishing(true)
    try {
      const updatedProfile = await authService.completeOnboarding(user.id, {
        display_name: user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? '',
        motivation: answers.motivation.join(', '),
        reminder_freq: answers.reminder_freq,
        subjects,
        birthday: birthday ? birthday.toISOString().split('T')[0] : null,
      })
      setProfile(updatedProfile)
      router.replace('/(auth)/onboarding/permissions' as any)
    } catch {
      Alert.alert('Something went wrong', 'Please check your connection and try again.')
    } finally {
      setIsFinishing(false)
    }
  }

  const motivationOptions = [
    'to capture memories in more than just words — voice, photos, and video too.',
    'a private place to journal about my life, just for me.',
    'to share life\'s moments with people who genuinely want to see them.',
    'my memories organized somewhere I can actually look back on them.',
    'to document life, but I need prompts and reminders to keep me motivated.',
  ]

  const isLastStep = step === TOTAL_STEPS

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >

        {/* Progress bar */}
        <View style={styles.topBar}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${(step / TOTAL_STEPS) * 100}%` }]} />
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

          {step === 1 && (
            <View style={styles.step}>
              {/* Account confirmed badge */}
              <View style={styles.confirmedRow}>
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.terracotta} />
                <Text style={styles.confirmedLabel}>Account created.</Text>
              </View>

              <View style={styles.stepHeader}>
                <Text style={styles.question}>What brings you to Echois?</Text>
                <Text style={styles.subtitle}>Pick up to two that feel most like you. I want...</Text>
              </View>

              <View style={styles.options}>
                {motivationOptions.map((opt) => (
                  <OptionButton
                    key={opt}
                    label={opt}
                    selected={answers.motivation.includes(opt)}
                    onPress={() => toggleMotivation(opt)}
                    fontSize={14}
                  />
                ))}
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.step}>
              <View style={styles.stepHeader}>
                <Text style={styles.question}>What do you love documenting?</Text>
                <Text style={styles.subtitle}>Pick up to four.</Text>
              </View>
              <View style={styles.subjectsGrid}>
                {SUBJECTS.map((s) => {
                  const selected = subjects.includes(s)
                  return (
                    <TouchableOpacity
                      key={s}
                      style={[styles.chip, selected && styles.chipActive]}
                      onPress={() => toggleSubject(s)}
                      accessibilityRole="checkbox"
                      accessibilityLabel={s}
                      accessibilityState={{ checked: selected }}
                    >
                      <Text style={[styles.chipLabel, selected && styles.chipLabelActive]}>{s}</Text>
                    </TouchableOpacity>
                  )
                })}
                {/* Custom subjects added via Other */}
                {subjects.filter((s) => !SUBJECTS.includes(s)).map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.chip, styles.chipActive]}
                    onPress={() => toggleSubject(s)}
                  >
                    <Text style={[styles.chipLabel, styles.chipLabelActive]}>{s}</Text>
                  </TouchableOpacity>
                ))}
                {/* +Other chip */}
                {subjects.length < 4 && (
                  <TouchableOpacity
                    style={styles.chip}
                    onPress={() => setShowOtherInput(true)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.chipLabel}>+ Other</Text>
                  </TouchableOpacity>
                )}
              </View>
              {showOtherInput && (
                <View style={styles.otherInputRow}>
                  <TextInput
                    style={styles.otherInput}
                    value={otherText}
                    onChangeText={setOtherText}
                    placeholder="Add your subject"
                    placeholderTextColor={colors.inkTertiary}
                    textAlign="center"
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={addOtherSubject}
                  />
                  <TouchableOpacity
                    style={styles.otherAddBtn}
                    onPress={addOtherSubject}
                    disabled={!otherText.trim()}
                  >
                    <Text style={styles.otherAddLabel}>Add</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {step === 3 && (
            <View style={styles.step}>
              <View style={styles.stepHeader}>
                <Text style={styles.question}>How often do you want to be reminded to share?</Text>
                <Text style={styles.subtitle}>You can update your preferences any time in settings.</Text>
              </View>

              <View style={styles.lastStepFields}>
                <View style={styles.remindersSection}>
                  <View style={styles.options}>
                    {([
                      { label: 'Daily', value: 'daily' },
                      { label: 'Weekly', value: 'weekly' },
                      { label: 'Never', value: 'prompted' },
                    ] as const).map((opt) => (
                      <OptionButton
                        key={opt.value}
                        label={opt.label}
                        selected={answers.reminder_freq === opt.value}
                        onPress={() => set('reminder_freq', opt.value)}
                        fontSize={13}
                      />
                    ))}
                  </View>
                </View>
              </View>
            </View>
          )}

          {step === 4 && (
            <View style={styles.step}>
              <View style={[styles.stepHeader, { gap: spacing.md }]}>
                <Text style={styles.question}>When's your birthday?</Text>
                <Text style={styles.subtitle}>Help us celebrate you on your day.</Text>
              </View>

              {showDatePicker ? (
                <View style={styles.pickerWrapper}>
                  <DateTimePicker
                    value={birthday ?? new Date(1990, 0, 1)}
                    mode="date"
                    display="spinner"
                    onChange={(event, date) => {
                      if (Platform.OS === 'android') {
                        setShowDatePicker(false)
                      }
                      if (date) setBirthday(date)
                    }}
                    minimumDate={new Date(1900, 0, 1)}
                    maximumDate={new Date()}
                    themeVariant="light"
                    textColor={colors.ink}
                    style={styles.datePicker}
                  />
                  {Platform.OS === 'ios' && (
                    <TouchableOpacity
                      style={styles.doneBtn}
                      onPress={() => setShowDatePicker(false)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.doneBtnLabel}>Done</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                birthday ? (
                  <TouchableOpacity
                    style={styles.selectedDateWrapper}
                    onPress={() => setShowDatePicker(true)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selectedDateCard}>
                      <Ionicons name="calendar-outline" size={20} color={colors.terracotta} />
                      <Text style={styles.selectedDateText}>
                        {birthday.toLocaleDateString('en-US', {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </Text>
                    </View>
                    <Text style={styles.changeDateText}>Tap to change your birthday</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={styles.addDayBtn} onPress={() => setShowDatePicker(true)} activeOpacity={0.75}>
                    <Text style={styles.addDayLabel}>Add my day.</Text>
                  </TouchableOpacity>
                )
              )}
            </View>
          )}

        </ScrollView>

        {/* Bottom nav */}
        <View style={styles.nav}>
          <TouchableOpacity onPress={back} hitSlop={8}>
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </TouchableOpacity>
          <Text style={styles.stepCount}>{step} of {TOTAL_STEPS}</Text>
          <TouchableOpacity onPress={next} hitSlop={8} disabled={isFinishing}>
            <Text style={[styles.continueLabel, isFinishing && { opacity: 0.4 }]}>
              {isFinishing ? 'Saving…' : isLastStep ? 'Begin my story.' : 'Continue.'}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function OptionButton({ label, selected, onPress, fontSize = 11 }: {
  label: string; selected: boolean; onPress: () => void; fontSize?: number
}) {
  return (
    <TouchableOpacity
      style={[styles.option, selected && styles.optionSelected]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      <Text style={[styles.optionLabel, selected && styles.optionLabelSelected, { fontSize }]}>{label}</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },

  topBar: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  progressTrack: {
    height: 2,
    backgroundColor: colors.border,
    borderRadius: 1,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.ink,
    borderRadius: 1,
  },

  scroll: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },

  confirmedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.lg,
  },
  confirmedLabel: {
    fontFamily: fonts.meta,
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },

  step: { gap: spacing.xl },
  stepHeader: { gap: spacing.sm },
  question: {
    fontFamily: fonts.heading,
    fontSize: 30,
    color: colors.ink,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
    lineHeight: 22,
  },

  options: { gap: spacing.sm },
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    paddingHorizontal: spacing.md,
  },
  optionSelected: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  optionLabel: { fontFamily: fonts.ui, fontSize: 11, color: colors.ink },
  optionLabelSelected: { color: colors.bg },

  subjectsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  chipLabel: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.inkSecondary,
  },
  chipLabelActive: {
    color: colors.bg,
  },

  lastStepFields: { gap: spacing.xl },
  remindersSection: { gap: spacing.md },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  stepCount: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.inkTertiary,
  },
  continueLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.ink,
  },
  datePicker: {
    width: '100%',
  },
  addDayBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  addDayLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.ink,
  },
  otherInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  otherInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  otherAddBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  otherAddLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 0.5,
  },
  selectedDateWrapper: {
    alignItems: 'center',
    gap: 8,
    marginVertical: spacing.md,
  },
  selectedDateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    width: '100%',
    justifyContent: 'center',
  },
  selectedDateText: {
    fontFamily: fonts.subheading,
    fontSize: 16,
    color: colors.ink,
  },
  changeDateText: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
  },
  pickerWrapper: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  doneBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 12,
    paddingHorizontal: 24,
    width: '100%',
    alignItems: 'center',
  },
  doneBtnLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.bg,
  },
})
