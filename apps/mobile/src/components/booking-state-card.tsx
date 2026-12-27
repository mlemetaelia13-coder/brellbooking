import { useEffect, useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { CalendarClock, CheckCircle2, Clock3, ReceiptText, ShieldCheck, X } from "lucide-react-native";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../theme/theme-provider";

export type MobileBookingState = {
  status: string;
  bookingReference: string;
  startsAt?: string;
  endsAt?: string;
  holdExpiresAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  refundStatus?: string | null;
  serviceName?: string;
  locationName?: string;
};

export function BookingStateCard({ booking, children, onPress }: {
  booking: MobileBookingState;
  children?: ReactNode;
  onPress?: () => void;
}) {
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!booking.holdExpiresAt || !["HELD", "PENDING_PAYMENT"].includes(booking.status)) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((new Date(booking.holdExpiresAt!).getTime() - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [booking.holdExpiresAt, booking.status]);

  const pending = ["HELD", "PENDING_PAYMENT"].includes(booking.status);
  const confirmed = ["CONFIRMED", "RESCHEDULED"].includes(booking.status);
  const cancelled = ["CANCELLED", "DECLINED", "EXPIRED"].includes(booking.status);
  const completed = booking.status === "COMPLETED";
  const tint = pending ? "#D97706" : confirmed ? colors.primary : cancelled ? "#E11D48" : completed ? "#059669" : "#64748B";
  const title = pending ? "PENDING PAYMENT" : confirmed ? "CONFIRMED · QR PASS READY" : completed ? "COMPLETED · VERIFIED" : booking.status === "NEEDS_MANUAL_RESOLUTION" ? "PAYMENT · MANUAL REVIEW" : booking.status.replaceAll("_", " ");

  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[styles.card, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
      <View style={styles.heading}>
        <View style={[styles.pill, { backgroundColor: tint + "18" }]}><Text style={[styles.pillText, { color: tint }]}>{title}</Text></View>
        <Text style={[styles.reference, { color: colors.textSecondary }]}>#{booking.bookingReference}</Text>
      </View>
      {pending ? <View style={[styles.info, { backgroundColor: tint + "12" }]}><Clock3 size={15} color={tint}/><Text style={[styles.body, { color: colors.textPrimary }]}>{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} left to complete payment</Text></View> : null}
      {confirmed ? <View style={[styles.info, { backgroundColor: colors.surfaceSecondary }]}><ShieldCheck size={16} color={colors.primary}/><Text style={[styles.body, { color: colors.textPrimary }]}>Your QR pass is ready for check-in.</Text></View> : null}
      {cancelled ? <View style={styles.details}>
        <Text style={[styles.body, { color: colors.textSecondary }]}>Closed {booking.cancelledAt ? new Date(booking.cancelledAt).toLocaleString() : booking.status.toLowerCase()}</Text>
        {booking.cancelReason ? <Text style={[styles.body, { color: colors.textSecondary }]}>{booking.cancelReason}</Text> : null}
        {booking.refundStatus ? <Text style={[styles.body, { color: colors.textSecondary }]}>Refund: {booking.refundStatus.replaceAll("_", " ")}</Text> : null}
      </View> : null}
      {booking.status === "NEEDS_MANUAL_RESOLUTION" ? <View style={styles.info}><Text style={[styles.body, { color: "#C2410C" }]}>Payment needs merchant review. Please do not pay again.</Text></View> : null}
      {completed ? <View style={styles.info}><CheckCircle2 size={16} color="#059669"/><Text style={[styles.body, { color: colors.textPrimary }]}>Your booking has been completed.</Text><ReceiptText size={16} color={colors.primary}/></View> : null}
      {booking.serviceName ? <Text style={[styles.service, { color: colors.textPrimary }]}>{booking.serviceName}</Text> : null}
      {booking.locationName ? <Text style={[styles.body, { color: colors.textSecondary }]}>{booking.locationName}</Text> : null}
      {children}
    </Pressable>
  );
}

export function BookingDetailDrawer({ booking, visible, onClose }: {
  booking: MobileBookingState | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.drawer, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
          <View style={styles.drawerHeader}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Booking details</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close booking details"><X size={20} color={colors.textPrimary}/></Pressable>
          </View>
          {booking ? <>
            <Text style={[styles.pillText, { color: colors.primary }]}>{booking.status.replaceAll("_", " ")}</Text>
            <Text style={[styles.title, { color: colors.textPrimary }]}>{booking.bookingReference}</Text>
            {booking.serviceName ? <Text style={[styles.body, { color: colors.textSecondary }]}>{booking.serviceName}</Text> : null}
            {booking.locationName ? <Text style={[styles.body, { color: colors.textSecondary }]}>{booking.locationName}</Text> : null}
            {booking.startsAt ? <View style={styles.info}><CalendarClock size={15} color={colors.primary}/><Text style={[styles.body, { color: colors.textSecondary }]}>{new Date(booking.startsAt).toLocaleString()}</Text></View> : null}
            {booking.cancelReason ? <Text style={[styles.body, { color: colors.textSecondary }]}>{booking.cancelReason}</Text> : null}
            {booking.refundStatus ? <Text style={[styles.body, { color: colors.textSecondary }]}>Refund: {booking.refundStatus.replaceAll("_", " ")}</Text> : null}
          </> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { width: "100%", borderRadius: 22, borderWidth: 1, padding: 15, gap: 10 },
  heading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  pillText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.3 },
  reference: { fontSize: 10, fontWeight: "700" },
  info: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, borderRadius: 12, padding: 10 },
  details: { gap: 4, padding: 10 },
  service: { fontSize: 14, fontWeight: "800" },
  body: { fontSize: 11, lineHeight: 16 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end", padding: 10 },
  drawer: { borderWidth: 1, borderRadius: 24, padding: 20, gap: 12 },
  drawerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 17, fontWeight: "800" },
});
