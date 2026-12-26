import type { ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";

export type ButtonProps = {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  variant?: ButtonVariant;
  accessibilityLabel?: string;
};

export type BrellBookSymbol =
  | "explore"
  | "saved"
  | "bookings"
  | "profile"
  | "search"
  | "calendar"
  | "settings";
