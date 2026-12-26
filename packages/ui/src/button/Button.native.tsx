import { Pressable, Text, StyleSheet } from "react-native";
import type { ButtonProps } from "../types";

const palette = {
  primary: { backgroundColor: "#0D9488", color: "#FFFFFF", borderColor: "transparent" },
  secondary: { backgroundColor: "#FFFFFF", color: "#0F172A", borderColor: "#E2E8F0" },
  ghost: { backgroundColor: "transparent", color: "#0D9488", borderColor: "transparent" },
} as const;

export function Button({
  children,
  onPress,
  disabled = false,
  variant = "primary",
  accessibilityLabel,
}: ButtonProps) {
  const appearance = palette[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: appearance.backgroundColor,
          borderColor: appearance.borderColor,
          opacity: disabled ? 0.55 : pressed ? 0.82 : 1,
        },
      ]}
    >
      <Text style={[styles.label, { color: appearance.color }]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontFamily: "Manrope_700Bold",
    fontSize: 14,
    fontWeight: "700",
  },
});
