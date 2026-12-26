"use client";

import type { CSSProperties } from "react";
import type { ButtonProps } from "../types";

const baseStyle: CSSProperties = {
  minHeight: 44,
  padding: "0 18px",
  borderRadius: 10,
  border: "1px solid transparent",
  fontFamily: "Manrope, sans-serif",
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
  transition: "background-color 120ms ease, border-color 120ms ease",
};

const variants: Record<NonNullable<ButtonProps["variant"]>, CSSProperties> = {
  primary: { backgroundColor: "#0D9488", color: "#FFFFFF" },
  secondary: {
    backgroundColor: "#FFFFFF",
    color: "#0F172A",
    borderColor: "#E2E8F0",
  },
  ghost: { backgroundColor: "transparent", color: "#0D9488" },
};

export function Button({
  children,
  onPress,
  disabled = false,
  variant = "primary",
  accessibilityLabel,
}: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      aria-label={accessibilityLabel}
      style={{
        ...baseStyle,
        ...variants[variant],
        opacity: disabled ? 0.55 : 1,
        cursor: disabled ? "not-allowed" : "pointer",
      }}
    >
      {children}
    </button>
  );
}
