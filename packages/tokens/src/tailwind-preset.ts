export const tailwindPreset = {
  theme: {
    extend: {
      colors: {
        brand: {
          abyssal: "#064E4B",
          DEFAULT: "#0D9488",
          seafoam: "#2DD4BF",
        },
        canvas: "var(--bb-canvas)",
        surface: "var(--bb-surface)",
        "surface-secondary": "var(--bb-surface-secondary)",
        border: "var(--bb-border)",
        "text-primary": "var(--bb-text-primary)",
        "text-secondary": "var(--bb-text-secondary)",
      },
      fontFamily: {
        sans: ["var(--font-manrope)", "Manrope", "sans-serif"],
      },
      borderRadius: {
        control: "10px",
        card: "16px",
        panel: "20px",
      },
    },
  },
} as const;
