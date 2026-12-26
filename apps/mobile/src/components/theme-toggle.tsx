import { Pressable, StyleSheet } from "react-native";
import { SymbolView } from "expo-symbols";
import { useAppTheme } from "../theme/theme-provider";

export function ThemeToggle() {
  const { theme, setPreference } = useAppTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      onPress={() => setPreference(nextTheme)}
      style={styles.button}
    >
      <SymbolView
        name={{
          ios: theme === "dark" ? "sun.max" : "moon",
          android: theme === "dark" ? "light_mode" : "dark_mode",
          web: theme === "dark" ? "light_mode" : "dark_mode",
        }}
        size={19}
        tintColor={theme === "dark" ? "#F8FAFC" : "#0F172A"}
        weight="medium"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#64748B55",
  },
});
