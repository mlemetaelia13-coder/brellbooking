import { useRouter, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";
import { ArrowLeft, CalendarCheck2, ShieldCheck } from "lucide-react-native";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../../src/theme/theme-provider";
import { BookingStateCard, BookingDetailDrawer, type MobileBookingState } from "../../src/components/booking-state-card";

export default function BookingPassScreen() {
  const router = useRouter();
  const { reference } = useLocalSearchParams<{ reference: string }>();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const safeReference = Array.isArray(reference) ? reference[0] : reference || "";
  const qrValue = "brellbook://booking-pass/" + safeReference;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const bookingState: MobileBookingState = { status: "CONFIRMED", bookingReference: safeReference };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={[styles.back, { borderColor: colors.border }]}><ArrowLeft size={18} color={colors.textPrimary} /></Pressable>
        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Booking QR Pass</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={styles.stateCard}><BookingStateCard booking={bookingState} onPress={() => setDetailsOpen(true)} /></View>
      <BookingDetailDrawer booking={bookingState} visible={detailsOpen} onClose={() => setDetailsOpen(false)} />
      <View style={[styles.pass, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
        <View style={[styles.mark, { backgroundColor: colors.surfaceSecondary }]}><CalendarCheck2 size={24} color={colors.primary} /></View>
        <Text style={[styles.eyebrow, { color: colors.primary }]}>BRELLBOOK · BOOKING PASS</Text>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Your booking reference</Text>
        <View style={styles.qrFrame}>
          {safeReference ? <QRCode value={qrValue} size={190} color="#090A0C" backgroundColor="#FFFFFF" /> : null}
        </View>
        <Text selectable style={[styles.reference, { color: colors.textPrimary }]}>{safeReference || "Reference unavailable"}</Text>
        <View style={styles.secureRow}><ShieldCheck size={15} color={colors.primary} /><Text style={[styles.helper, { color: colors.textSecondary }]}>Show this QR pass to the business when you arrive.</Text></View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 58, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { width: 40, height: 40, borderWidth: 1, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 15, fontFamily: "Manrope_800ExtraBold" },
  stateCard: { alignSelf: "center", width: "88%", maxWidth: 420, marginTop: 18 },
  pass: { alignSelf: "center", width: "88%", maxWidth: 420, marginTop: 16, padding: 24, alignItems: "center", borderWidth: 1, borderRadius: 26 },
  mark: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 18 },
  eyebrow: { fontSize: 9, letterSpacing: 1.4, fontFamily: "Manrope_800ExtraBold" },
  title: { marginTop: 9, fontSize: 19, textAlign: "center", fontFamily: "Manrope_800ExtraBold" },
  qrFrame: { marginTop: 22, padding: 12, borderRadius: 18, backgroundColor: "#FFFFFF" },
  reference: { marginTop: 18, fontSize: 17, letterSpacing: 1, fontFamily: "Manrope_800ExtraBold" },
  secureRow: { marginTop: 15, flexDirection: "row", alignItems: "center", gap: 7 },
  helper: { fontSize: 10, fontFamily: "Manrope_500Medium" },
});
