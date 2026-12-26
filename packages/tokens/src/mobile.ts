import { brandColors, radii, semanticColors, spacing, themeTokens, typography } from "./index";
import type { ColorMode } from "./index";

export type MobileTheme = {
  colors: (typeof themeTokens)["light"] | (typeof themeTokens)["dark"];
  brand: typeof brandColors;
  semantic: typeof semanticColors;
  typography: typeof typography;
  spacing: typeof spacing;
  radii: typeof radii;
};

export function getMobileTheme(mode: ColorMode): MobileTheme {
  return {
    colors: themeTokens[mode],
    brand: brandColors,
    semantic: semanticColors,
    typography,
    spacing,
    radii,
  };
}
