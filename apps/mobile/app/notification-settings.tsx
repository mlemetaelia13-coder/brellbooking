import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft, Bell, Mail, MessageCircle, Phone, Smartphone } from "lucide-react-native";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../src/theme/theme-provider";
import { authGet, authPatch } from "../src/auth/auth-client";

type Preferences = {
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  pushEnabled: boolean;
};

const defaultPreferences: Preferences = {
  emailEnabled: true,
  smsEnabled: true,
  whatsappEnabled: true,
  pushEnabled: true,
};

export default function NotificationSettingsScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [preferences, setPreferences] = useState<Preferences>(defaultPreferences);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    authGet<Preferences>("notifications/preferences")
      .then((data) => { if (active) setPreferences({ ...defaultPreferences, ...data }); })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load notification preferences.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function toggle(key: keyof Preferences, value: boolean) {
    const previous = preferences;
    setPreferences((current) => ({ ...current, [key]: value }));
    setSaving(key);
    setError("");
    setNotice("");
    try {
      const updated = await authPatch<Preferences>("notifications/preferences", { [key]: value });
      setPreferences({ ...defaultPreferences, ...updated });
      setNotice("Notification preferences saved.");
    } catch (cause) {
      setPreferences(previous);
      setError(cause instanceof Error ? cause.message : "Unable to save this preference.");
    } finally {
      setSaving("");
    }
  }

  const items = [
    { key: "emailEnabled" as const, title: "Email", detail: "Booking confirmations and payment receipts.", icon: Mail },
    { key: "smsEnabled" as const, title: "SMS", detail: "Important booking updates to your phone.", icon: Phone },
    { key: "whatsappEnabled" as const, title: "WhatsApp", detail: "Booking changes and appointment reminders.", icon: MessageCircle },
    { key: "pushEnabled" as const, title: "Mobile push", detail: "Updates and booking-pass shortcuts on this device.", icon: Smartphone },
  ];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={[styles.back, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel="Go back">
          <ArrowLeft size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headingWrap}>
          <Text style={[styles.eyebrow, { color: colors.primary }]}>PROFILE · PREFERENCES</Text>
          <Text style={[styles.heading, { color: colors.textPrimary }]}>Notifications</Text>
        </View>
        <View style={[styles.bell, { backgroundColor: colors.surfaceSecondary }]}><Bell size={19} color={colors.primary} /></View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          Choose how BrellBook sends booking confirmations, payment updates and reminders.
        </Text>
        {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 35 }} /> : (
          <View style={[styles.card, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
            {items.map((item, index) => {
              const Icon = item.icon;
              return (
                <View key={item.key} style={[styles.item, index < items.length - 1 && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
                  <View style={[styles.iconWrap, { backgroundColor: colors.surfaceSecondary }]}><Icon size={18} color={colors.primary} /></View>
                  <View style={styles.copy}>
                    <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>{item.title}</Text>
                    <Text style={[styles.itemDetail, { color: colors.textSecondary }]}>{item.detail}</Text>
                  </View>
                  <Switch
                    value={preferences[item.key]}
                    onValueChange={(value) => void toggle(item.key, value)}
                    disabled={Boolean(saving)}
                    trackColor={{ false: colors.border, true: "#0D9488" }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              );
            })}
          </View>
        )}
        {saving ? <Text style={[styles.helper, { color: colors.textSecondary }]}>Saving preference…</Text> : null}
        {notice ? <Text accessibilityRole="status" style={[styles.notice, { color: colors.primary }]}>{notice}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: 13 },
  headingWrap: { flex: 1, gap: 2 },
  eyebrow: { fontSize: 9, fontFamily: "Manrope_800ExtraBold", letterSpacing: 1.3 },
  heading: { fontSize: 22, fontFamily: "Manrope_800ExtraBold" },
  bell: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingBottom: 50 },
  description: { marginTop: 16, marginBottom: 20, fontSize: 13, lineHeight: 20, fontFamily: "Manrope_400Regular" },
  card: { borderWidth: 1, borderRadius: 22, paddingHorizontal: 15 },
  item: { minHeight: 84, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  iconWrap: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 4 },
  itemTitle: { fontSize: 13, fontFamily: "Manrope_700Bold" },
  itemDetail: { fontSize: 10, lineHeight: 15, fontFamily: "Manrope_400Regular" },
  helper: { marginTop: 14, fontSize: 11, fontFamily: "Manrope_500Medium" },
  notice: { marginTop: 14, fontSize: 11, fontFamily: "Manrope_700Bold" },
  error: { marginTop: 14, color: "#DC2626", fontSize: 11, fontFamily: "Manrope_600SemiBold" },
});
