export type ColorMode = "light" | "dark";

export const brandColors = {
  deepAbyssalTeal: "#064E4B",
  coreOceanTeal: "#0D9488",
  radiantSeafoam: "#2DD4BF",
} as const;

export const semanticColors = {
  confirmed: "#10B981",
  pending: "#F59E0B",
  unavailable: "#EF4444",
  checkIn: "#3B82F6",
} as const;

export const themeTokens = {
  light: {
    canvas: "#F8FAFC",
    surface: "#FFFFFF",
    surfaceSecondary: "#F1F5F9",
    border: "#E2E8F0",
    textPrimary: "#0F172A",
    textSecondary: "#475569",
    muted: "#64748B",
    primary: brandColors.coreOceanTeal,
    primaryHover: brandColors.deepAbyssalTeal,
    accent: brandColors.radiantSeafoam,
    glassSurface: "rgba(255, 255, 255, 0.78)",
    glassBorder: "rgba(255, 255, 255, 0.35)",
    glassInnerBorder: "rgba(255, 255, 255, 0.35)",
  },
  dark: {
    canvas: "#090A0C",
    surface: "#14161A",
    surfaceSecondary: "#1C1F26",
    border: "#242730",
    textPrimary: "#F8FAFC",
    textSecondary: "#94A3B8",
    muted: "#64748B",
    primary: brandColors.coreOceanTeal,
    primaryHover: brandColors.deepAbyssalTeal,
    accent: brandColors.radiantSeafoam,
    glassSurface: "rgba(20, 22, 26, 0.78)",
    glassBorder: "rgba(255, 255, 255, 0.10)",
    glassInnerBorder: "rgba(255, 255, 255, 0.10)",
  },
} as const;

export const typography = {
  family: "Manrope",
  weights: {
    regular: 400,
    medium: 500,
    semiBold: 600,
    bold: 700,
    extraBold: 800,
  },
} as const;

export const spacing = {
  0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64,
} as const;

export const radii = {
  xs: 6, sm: 8, md: 12, lg: 16, xl: 20, pill: 999,
} as const;

export const glass = {
  blurRadius: 24,
  webBackdropBlur: "blur(24px)",
  lightOpacity: 0.78,
  darkOpacity: 0.78,
  lightBorder: "rgba(255, 255, 255, 0.35)",
  darkBorder: "rgba(255, 255, 255, 0.10)",
  navigationHeight: 60,
  navigationMaxWidth: 358,
  navigationRadius: 30,
  navigationBottomMargin: 16,
} as const;

export const shadows = {
  cardLight: "0 8px 24px rgba(15, 23, 42, 0.06)",
  cardDark: "0 8px 24px rgba(0, 0, 0, 0.18)",
  glassLight: "0 10px 28px rgba(15, 23, 42, 0.10)",
  glassDark: "0 10px 28px rgba(0, 0, 0, 0.24)",
} as const;

export function getThemeTokens(mode: ColorMode) {
  return themeTokens[mode];
}
