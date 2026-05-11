import {
  TouchableOpacity, Text, ActivityIndicator, StyleSheet,
  ViewStyle, TextStyle, StyleProp,
} from 'react-native'
import { colors, fonts, radius } from '@/lib/theme'

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive'

interface ButtonProps {
  label: string
  onPress: () => void
  variant?: Variant
  isLoading?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  textStyle?: StyleProp<TextStyle>
}

export function Button({
  label, onPress, variant = 'primary', isLoading, disabled, style, textStyle,
}: ButtonProps) {
  const isDisabled = disabled || isLoading

  return (
    <TouchableOpacity
      style={[styles.base, styles[variant], isDisabled && styles.disabled, style]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: !!isLoading }}
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? colors.bg : colors.ink} />
      ) : (
        <Text style={[styles.label, styles[`${variant}Label`], textStyle]}>{label}</Text>
      )}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.sm,
    paddingVertical: 16,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  disabled: { opacity: 0.4 },

  primary: { backgroundColor: colors.ink },
  primaryLabel: { fontFamily: fonts.uiBold, color: colors.bg, fontSize: 15, letterSpacing: 0.2 },

  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  secondaryLabel: { fontFamily: fonts.uiBold, color: colors.ink, fontSize: 15 },

  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.terracotta },
  ghostLabel: { fontFamily: fonts.uiBold, color: colors.terracotta, fontSize: 15, letterSpacing: 0.2 },

  destructive: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.error },
  destructiveLabel: { fontFamily: fonts.ui, color: colors.error, fontSize: 15 },

  label: {},
})
