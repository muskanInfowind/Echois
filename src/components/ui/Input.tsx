import { ReactNode } from 'react'
import {
  View, Text, TextInput, StyleSheet, TextInputProps, StyleProp, ViewStyle,
} from 'react-native'
import { colors, fonts } from '@/lib/theme'

interface InputProps extends TextInputProps {
  label: string
  error?: string
  containerStyle?: StyleProp<ViewStyle>
  rightAccessory?: ReactNode
}

export function Input({ label, error, containerStyle, rightAccessory, ...props }: InputProps) {
  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputRow, error ? styles.inputRowError : undefined]}>
        <TextInput
          style={[
            styles.input,
            rightAccessory ? styles.inputWithAccessory : undefined,
            props.multiline ? styles.multiline : undefined,
          ]}
          placeholderTextColor={colors.inkTertiary}
          {...props}
        />
        {rightAccessory ? (
          <View style={styles.accessory}>{rightAccessory}</View>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  label: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.inkTertiary,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  inputRowError: { borderBottomColor: colors.error },
  input: {
    flex: 1,
    paddingHorizontal: 0,
    paddingVertical: 12,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  inputWithAccessory: { paddingRight: 8 },
  multiline: { minHeight: 100, textAlignVertical: 'top', paddingTop: 12 },
  accessory: { paddingRight: 4 },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.error },
})
