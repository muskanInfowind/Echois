import { useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity,
  TextInput, Switch, Platform, KeyboardAvoidingView,
} from 'react-native'
import DateTimePicker from '@react-native-community/datetimepicker'
import { Ionicons } from '@expo/vector-icons'
import { colors, fonts, spacing, radius } from '@/lib/theme'

interface CreatePromptSheetProps {
  visible: boolean
  onClose: () => void
  onCreate: (
    body: string,
    opts?: {
      reminderType?: 'date' | 'frequency'
      reminderDate?: Date
      reminderFreq?: 'weekly' | 'monthly'
    }
  ) => Promise<void>
}

export function CreatePromptSheet({ visible, onClose, onCreate }: CreatePromptSheetProps) {
  const [body, setBody] = useState('')
  const [reminderOn, setReminderOn] = useState(false)
  const [reminderMode, setReminderMode] = useState<'date' | 'frequency'>('date')
  const [reminderDate, setReminderDate] = useState<Date>(() => {
    const d = new Date()
    d.setDate(d.getDate() + 7)
    return d
  })
  const [reminderFreq, setReminderFreq] = useState<'weekly' | 'monthly'>('weekly')
  const [isSaving, setIsSaving] = useState(false)

  function reset() {
    setBody('')
    setReminderOn(false)
    setReminderMode('date')
    const d = new Date(); d.setDate(d.getDate() + 7)
    setReminderDate(d)
    setReminderFreq('weekly')
    setIsSaving(false)
  }

  async function handleSave() {
    if (!body.trim()) return
    setIsSaving(true)
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Request timed out. Please try again.')), 15000)
    )
    try {
      await Promise.race([
        onCreate(
          body.trim(),
          reminderOn
            ? {
                reminderType: reminderMode,
                reminderDate: reminderMode === 'date' ? reminderDate : undefined,
                reminderFreq: reminderMode === 'frequency' ? reminderFreq : undefined,
              }
            : undefined
        ),
        timeout,
      ])
      reset()
      onClose()
    } catch {
      setIsSaving(false)
    }
  }

  function handleClose() {
    reset()
    onClose()
  }

  const dateLabel = reminderDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  if (!visible) return null

  return (
    <View style={StyleSheet.absoluteFill}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={handleClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.kav}
      >
      <View style={styles.sheet}>
        {/* Handle */}
        <View style={styles.handle} />

        <Text style={styles.heading}>New Prompt</Text>

        {/* Prompt input */}
        <TextInput
          style={styles.input}
          placeholder="What do you want to write about?"
          placeholderTextColor={colors.inkTertiary}
          value={body}
          onChangeText={setBody}
          multiline
          autoFocus
        />

        {/* Remind me toggle */}
        <View style={styles.reminderRow}>
          <Text style={styles.reminderLabel}>Remind me</Text>
          <Switch
            value={reminderOn}
            onValueChange={setReminderOn}
            trackColor={{ true: colors.ink, false: colors.border }}
            thumbColor={colors.surface}
          />
        </View>

        {reminderOn && (
          <View style={styles.reminderOptions}>
            {/* Mode selector */}
            <View style={styles.modeRow}>
              <TouchableOpacity
                style={[styles.modeBtn, reminderMode === 'date' && styles.modeBtnActive]}
                onPress={() => setReminderMode('date')}
              >
                <Text style={[styles.modeBtnLabel, reminderMode === 'date' && styles.modeBtnLabelActive]}>
                  On a date
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeBtn, reminderMode === 'frequency' && styles.modeBtnActive]}
                onPress={() => setReminderMode('frequency')}
              >
                <Text style={[styles.modeBtnLabel, reminderMode === 'frequency' && styles.modeBtnLabelActive]}>
                  Repeating
                </Text>
              </TouchableOpacity>
            </View>

            {reminderMode === 'date' && (
              <View>
                <DateTimePicker
                  value={reminderDate}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'compact' : 'default'}
                  minimumDate={new Date()}
                  onChange={(_, date) => { if (date) setReminderDate(date) }}
                  style={styles.datePicker}
                />
              </View>
            )}

            {reminderMode === 'frequency' && (
              <View style={styles.freqRow}>
                {(['weekly', 'monthly'] as const).map((f) => (
                  <TouchableOpacity
                    key={f}
                    style={[styles.freqChip, reminderFreq === f && styles.freqChipActive]}
                    onPress={() => setReminderFreq(f)}
                  >
                    <Text style={[styles.freqLabel, reminderFreq === f && styles.freqLabelActive]}>
                      {f.charAt(0).toUpperCase() + f.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Save button */}
        <TouchableOpacity
          style={[styles.saveBtn, (!body.trim() || isSaving) && styles.saveBtnDim]}
          onPress={handleSave}
          disabled={!body.trim() || isSaving}
        >
          <Text style={styles.saveBtnLabel}>
            {isSaving ? 'Saving…' : 'Save Prompt'}
          </Text>
        </TouchableOpacity>
      </View>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  kav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: spacing.xl,
    paddingBottom: 40,
    paddingTop: 12,
    gap: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.sm,
  },
  heading: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  input: {
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
    lineHeight: 26,
    minHeight: 80,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    textAlignVertical: 'top',
    backgroundColor: colors.surface,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reminderLabel: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: colors.ink,
  },
  reminderOptions: {
    gap: spacing.md,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  modeBtnActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  modeBtnLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  modeBtnLabelActive: {
    color: colors.surface,
  },
  datePicker: {
    alignSelf: 'flex-start',
  },
  freqRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  freqChip: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  freqChipActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  freqLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.inkSecondary,
  },
  freqLabelActive: {
    color: colors.surface,
  },
  saveBtn: {
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  saveBtnDim: {
    opacity: 0.4,
  },
  saveBtnLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.surface,
  },
})
