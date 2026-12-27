import { useState } from "react";
import { Link } from "expo-router";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { Button } from "@brellbook/ui";
import { FloatingLiquidNavPill } from "../src/components/floating-liquid-nav-pill";
import type { NavigationTab } from "../src/components/floating-liquid-nav-pill";
import { ThemeToggle } from "../src/components/theme-toggle";
import { AppSymbol } from "../src/components/app-symbol";
import { BrellBookIcon } from "../src/components/brellbook-icon";
import { useAppTheme } from "../src/theme/theme-provider";

const categoryItems = [
  { title: "Appointments", detail: "Salons, studios and professional services.", symbol: "calendar" as const },
  { title: "Stays", detail: "Hotels, lodges and short stays.", symbol: "explore" as const },
  { title: "Experiences", detail: "Tours, activities and group sessions.", symbol: "bookings" as const },
  { title: "Events", detail: "Tickets and scheduled events.", symbol: "saved" as const },
];

export default function HomeScreen() {
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [activeTab, setActiveTab] = useState<NavigationTab>("explore");

  const emptyState = {
    saved: {
      title: "Your saved places",
      message: "Businesses and services you save will appear here.",
    },
    bookings: {
      title: "Your bookings",
      message: "Your upcoming reservations and receipts will appear here.",
    },
    profile: {
      title: "Your account",
      message: "Account preferences, currency and business access will live here.",
    },
  } as const;

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.screen, { backgroundColor: colors.canvas }]}
    >
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <BrellBookIcon size={34} />
          <Text style={[styles.brandName, { color: colors.textPrimary }]}>BrellBook</Text>
        </View>
        <View style={styles.headerActions}><ThemeToggle /><Link href="/login" style={styles.signIn}>Sign in</Link></View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "explore" ? (
          <>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>BOOKING, MADE CLEAR</Text>
            <Text style={[styles.heading, { color: colors.textPrimary }]}>
              Find your next booking.
            </Text>
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              Search services, stays and experiences from businesses on BrellBook.
            </Text>

            <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <AppSymbol name="search" size={20} color={colors.muted} theme={theme} />
              <TextInput
                accessibilityLabel="Search businesses and services"
                placeholder="What would you like to book?"
                placeholderTextColor={colors.muted}
                style={[styles.searchInput, { color: colors.textPrimary }]}
                returnKeyType="search"
              />
            </View>

            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Browse categories</Text>
            <View style={styles.categoryList}>
              {categoryItems.map((item) => (
                <View
                  key={item.title}
                  style={[styles.categoryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <View style={[styles.categoryIcon, { backgroundColor: colors.surfaceSecondary }]}>
                    <AppSymbol name={item.symbol} size={21} color={colors.textPrimary} theme={theme} />
                  </View>
                  <View style={styles.categoryCopy}>
                    <Text style={[styles.categoryTitle, { color: colors.textPrimary }]}>{item.title}</Text>
                    <Text style={[styles.categoryDetail, { color: colors.textSecondary }]}>{item.detail}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : (
          <View style={[styles.emptyState, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.textPrimary }]}>{emptyState[activeTab].title}</Text>
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              {emptyState[activeTab].message}
            </Text>
            {activeTab !== "profile" ? (
              <Button onPress={() => setActiveTab("explore")} variant="primary">
                Explore BrellBook
              </Button>
            ) : (
              <Link href="/notification-settings" style={styles.profileAction}>Notification preferences</Link>
            )}
          </View>
        )}
      </ScrollView>

      <FloatingLiquidNavPill activeTab={activeTab} onTabChange={setActiveTab} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    height: 58,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  signIn: { color: "#0D9488", fontSize: 12, fontFamily: "Manrope_700Bold" },
  brandName: {
    fontSize: 17,
    fontFamily: "Manrope_800ExtraBold",
    letterSpacing: -0.7,
  },
  scrollContent: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 132 },
  eyebrow: { fontSize: 11, fontFamily: "Manrope_800ExtraBold", letterSpacing: 1.4 },
  heading: {
    marginTop: 12,
    fontSize: 31,
    lineHeight: 39,
    letterSpacing: -1.2,
    fontFamily: "Manrope_800ExtraBold",
  },
  description: { marginTop: 9, fontSize: 14, lineHeight: 22, fontFamily: "Manrope_400Regular" },
  searchBox: {
    marginTop: 25,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: "Manrope_500Medium" },
  sectionTitle: { marginTop: 31, marginBottom: 13, fontSize: 15, fontFamily: "Manrope_700Bold" },
  categoryList: { gap: 10 },
  categoryCard: {
    minHeight: 76,
    padding: 13,
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  categoryIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  categoryCopy: { flex: 1, gap: 3 },
  categoryTitle: { fontSize: 13, fontFamily: "Manrope_700Bold" },
  categoryDetail: { fontSize: 11, lineHeight: 16, fontFamily: "Manrope_400Regular" },
  emptyState: { marginTop: 90, padding: 23, borderRadius: 18, borderWidth: 1, gap: 12 },
  profileAction: { alignSelf: "flex-start", color: "#0D9488", fontSize: 12, fontFamily: "Manrope_700Bold", paddingVertical: 12 },
});
