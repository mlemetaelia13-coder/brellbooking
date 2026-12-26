import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BrellBookIcon } from "./brellbook-icon";
import { ThemeToggle } from "./theme-toggle";
import { useAppTheme } from "../theme/theme-provider";
import { getMobileTheme } from "@brellbook/tokens/mobile";

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.canvas }]} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <View style={styles.brand}><BrellBookIcon size={30} /><Text style={[styles.brandText, { color: colors.textPrimary }]}>BrellBook</Text></View>
        <ThemeToggle />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>{eyebrow}</Text>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
        <View style={[styles.card, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { height: 58, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", alignItems: "center", gap: 9 },
  brandText: { fontSize: 16, fontFamily: "Manrope_800ExtraBold", letterSpacing: -0.5 },
  scroll: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 30 },
  intro: { alignItems: "center", marginBottom: 20 },
  eyebrow: { fontSize: 10, fontFamily: "Manrope_800ExtraBold", letterSpacing: 1.8 },
  title: { marginTop: 10, textAlign: "center", fontSize: 25, lineHeight: 32, fontFamily: "Manrope_800ExtraBold", letterSpacing: -0.8 },
  subtitle: { marginTop: 7, textAlign: "center", fontSize: 12, lineHeight: 18, fontFamily: "Manrope_400Regular" },
  card: { width: "100%", maxWidth: 440, alignSelf: "center", borderRadius: 21, borderWidth: 1, padding: 20 },
});
