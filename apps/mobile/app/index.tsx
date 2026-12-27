import { useEffect, useState } from "react";
import { Link, useRouter } from "expo-router";
import { Alert, Linking, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { Button } from "@brellbook/ui";
import { FloatingLiquidNavPill } from "../src/components/floating-liquid-nav-pill";
import type { NavigationTab } from "../src/components/floating-liquid-nav-pill";
import { ThemeToggle } from "../src/components/theme-toggle";
import { AppSymbol } from "../src/components/app-symbol";
import { BrellBookIcon } from "../src/components/brellbook-icon";
import { useAppTheme } from "../src/theme/theme-provider";
import { authGet, authPatch, authPost } from "../src/auth/auth-client";
import { BookingStateCard, BookingDetailDrawer, type MobileBookingState } from "../src/components/booking-state-card";

const categoryItems = [
  { title: "Appointments", detail: "Salons, studios and professional services.", symbol: "calendar" as const },
  { title: "Stays", detail: "Hotels, lodges and short stays.", symbol: "explore" as const },
  { title: "Experiences", detail: "Tours, activities and group sessions.", symbol: "bookings" as const },
  { title: "Events", detail: "Tickets and scheduled events.", symbol: "saved" as const },
];

type CustomerBooking = MobileBookingState & {
  id: string;
  amount?: string;
  currency?: string;
  serviceItem?: { name: string; durationMinutes: number };
  location?: { name: string; city?: string | null };
  organization?: {
    slug: string;
    businessProfile?: { displayName?: string | null } | null;
    policy?: { cancellationTerms?: string | null; cancellationWindowHours?: number; allowReschedule?: boolean } | null;
  };
  passCode?: string | null;
  customerReview?: { id: string; rating: number; body?: string | null; isVerified: boolean; createdAt: string } | null;
};

export default function HomeScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [activeTab, setActiveTab] = useState<NavigationTab>("explore");
  const [customerBookings, setCustomerBookings] = useState<CustomerBooking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<CustomerBooking | null>(null);
  const [bookingsSignedOut, setBookingsSignedOut] = useState(false);
  const [reschedulingBooking, setReschedulingBooking] = useState<CustomerBooking | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState("");
  const [rescheduleBusy, setRescheduleBusy] = useState(false);
  const [reviewingBooking, setReviewingBooking] = useState<CustomerBooking | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    if (activeTab !== "bookings") return;
    let active = true;
    setBookingsLoading(true);
    setBookingsError("");
    setBookingsSignedOut(false);
    authGet<CustomerBooking[]>("customer/bookings")
      .then((rows) => { if (active) setCustomerBookings(Array.isArray(rows) ? rows : []); })
      .catch((cause) => {
        if (!active) return;
        const message = cause instanceof Error ? cause.message : "Unable to load bookings.";
        setBookingsError(message);
        setBookingsSignedOut(/authentication|unauthorized|session/i.test(message));
      })
      .finally(() => { if (active) setBookingsLoading(false); });
    return () => { active = false; };
  }, [activeTab]);

  const refreshCustomerBookings = async () => {
    const rows = await authGet<CustomerBooking[]>("customer/bookings");
    setCustomerBookings(Array.isArray(rows) ? rows : []);
  };

  const submitCustomerReschedule = async () => {
    if (!reschedulingBooking || !rescheduleValue.trim()) return;
    const nextStart = new Date(rescheduleValue);
    if (Number.isNaN(nextStart.getTime()) || nextStart <= new Date()) {
      Alert.alert("Choose a future time", "Enter a valid future date and time, including the timezone offset.");
      return;
    }
    setRescheduleBusy(true);
    try {
      await authPatch("customer/bookings/" + reschedulingBooking.id + "/reschedule", {
        startAt: nextStart.toISOString(),
        reason: "Rescheduled by customer.",
      });
      await refreshCustomerBookings();
      setReschedulingBooking(null);
      setRescheduleValue("");
      Alert.alert("Booking updated", "Your new booking time has been saved.");
    } catch (cause) {
      Alert.alert("Unable to reschedule", cause instanceof Error ? cause.message : "Please check availability and try again.");
    } finally {
      setRescheduleBusy(false);
    }
  };

  const shareBookingReceipt = async (booking: CustomerBooking) => {
    const businessName = booking.organization?.businessProfile?.displayName || "BrellBook business";
    const when = booking.startsAt
      ? new Intl.DateTimeFormat("en-TZ", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(booking.startsAt))
      : "Date not available";
    const text = [
      "BRELLBOOK BOOKING RECEIPT",
      "Reference: " + booking.bookingReference,
      "Business: " + businessName,
      "Service: " + (booking.serviceItem?.name || "Booking"),
      "Branch: " + (booking.location?.name || "Not supplied"),
      "Date: " + when,
      "Status: " + booking.status,
      "Amount: " + (booking.currency || "TZS") + " " + Number(booking.amount || 0).toLocaleString(),
      "Refund status: " + (booking.refundStatus || "NOT_APPLICABLE"),
      "Generated by BrellBook",
    ].join("\\n");
    await Share.share({ message: text, title: "BrellBook receipt " + booking.bookingReference });
  };

  const submitMobileReview = async () => {
    if (!reviewingBooking) return;
    setReviewBusy(true);
    try {
      await authPost("customer/bookings/" + reviewingBooking.id + "/review", {
        rating: reviewRating,
        body: reviewBody.trim(),
      });
      await refreshCustomerBookings();
      setReviewingBooking(null);
      setReviewRating(5);
      setReviewBody("");
      Alert.alert("Review published", "Your verified review has been linked to this completed booking.");
    } catch (cause) {
      Alert.alert("Unable to publish review", cause instanceof Error ? cause.message : "Please try again.");
    } finally {
      setReviewBusy(false);
    }
  };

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
        ) : activeTab === "bookings" ? (
          <View style={styles.bookingList}>
            <Text style={[styles.eyebrow, { color: colors.primary }]}>YOUR RESERVATIONS</Text>
            <Text style={[styles.heading, { color: colors.textPrimary }]}>Your bookings</Text>
            <Text style={[styles.description, { color: colors.textSecondary }]}>Upcoming appointments, payment status and completed reservations.</Text>
            {bookingsLoading ? Array.from({ length: 3 }, (_, i) => <View key={i} style={[styles.bookingSkeleton, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]} />) : null}
            {bookingsError ? <View style={[styles.emptyState, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.description, { color: colors.textSecondary }]}>{bookingsError}</Text>{bookingsSignedOut ? <Link href="/login" style={styles.profileAction}>Sign in to view bookings</Link> : <Button onPress={() => setActiveTab("explore")} variant="primary">Explore BrellBook</Button>}</View> : null}
            {!bookingsLoading && !bookingsError && customerBookings.length === 0 ? <View style={[styles.emptyState, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.heading, { color: colors.textPrimary }]}>No bookings yet</Text><Text style={[styles.description, { color: colors.textSecondary }]}>Your bookings will appear here after you book using your BrellBook account email.</Text><Button onPress={() => setActiveTab("explore")} variant="primary">Explore BrellBook</Button></View> : null}
            {customerBookings.map((booking) => (
              <BookingStateCard
                key={booking.id}
                booking={{
                  status: booking.status,
                  bookingReference: booking.bookingReference,
                  startsAt: booking.startsAt,
                  endsAt: booking.endsAt,
                  holdExpiresAt: booking.holdExpiresAt,
                  cancelledAt: booking.cancelledAt,
                  cancelReason: booking.cancelReason,
                  refundStatus: booking.refundStatus,
                  serviceName: booking.serviceItem?.name,
                  locationName: booking.location?.name,
                  cancellationTerms: booking.organization?.policy?.cancellationTerms,
                }}
                onPress={() => setSelectedBooking(booking)}
                actions={{
                  ...(booking.status === "PENDING_PAYMENT" ? { onCompletePayment: () => {
                    void authPost<{ redirectUrl: string }>("payments/pesapal/initiate", { bookingId: booking.id })
                      .then((result) => Linking.openURL(result.redirectUrl))
                      .catch((cause) => Alert.alert("Payment unavailable", cause instanceof Error ? cause.message : "Unable to open payment."));
                  } } : {}),
                  ...(["HELD", "PENDING_PAYMENT"].includes(booking.status) ? {
                    onCancelHold: () => Alert.alert("Cancel hold", (booking.organization?.policy?.cancellationTerms || "A temporary hold has not been confirmed. Releasing it returns the slot to availability.") + "\n\nRelease this temporary booking hold?", [
                      { text: "Keep hold", style: "cancel" },
                      { text: "Release hold", style: "destructive", onPress: () => {
                        void authPatch("customer/bookings/" + booking.id + "/cancel", { reason: "Cancelled by customer." })
                          .then(refreshCustomerBookings)
                          .catch((cause) => Alert.alert("Unable to release hold", cause instanceof Error ? cause.message : "Please retry."));
                      } },
                    ]),
                  } : {}),
                  ...(["PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"].includes(booking.status) ? {
                    onCancelBooking: () => Alert.alert("Cancel booking", (booking.organization?.policy?.cancellationTerms || "Refund eligibility follows the business cancellation window and may require merchant review.") + "\n\nAre you sure you want to cancel this booking?", [
                      { text: "Keep booking", style: "cancel" },
                      { text: "Cancel booking", style: "destructive", onPress: () => {
                        void authPatch("customer/bookings/" + booking.id + "/cancel", { reason: "Cancelled by customer." })
                          .then(refreshCustomerBookings)
                          .catch((cause) => Alert.alert("Unable to cancel", cause instanceof Error ? cause.message : "Please retry."));
                      } },
                    ]),
                  } : {}),
                  ...(["CONFIRMED", "RESCHEDULED"].includes(booking.status) ? {
                    onReschedule: () => {
                      setReschedulingBooking(booking);
                      setRescheduleValue("");
                    },
                  } : {}),
                  ...(["CANCELLED", "DECLINED", "EXPIRED"].includes(booking.status) && booking.organization?.slug ? {
                    onBookAgain: () => router.push({ pathname: "/b/[slug]", params: { slug: booking.organization!.slug } }),
                  } : {}),
                  ...(booking.status === "COMPLETED" ? {
                    onDownloadReceipt: () => void shareBookingReceipt(booking),
                    ...(!booking.customerReview ? { onLeaveReview: () => { setReviewingBooking(booking); setReviewRating(5); setReviewBody(""); } } : {}),
                  } : {}),
                }}
              />
            ))}
            {reschedulingBooking ? <View style={[styles.reschedulePanel, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Reschedule booking</Text>
              <Text style={[styles.description, { color: colors.textSecondary }]}>
                Enter the new date/time with a timezone offset, for example 2027-01-15T10:00:00+03:00.
              </Text>
              <TextInput
                accessibilityLabel="New booking date and time"
                value={rescheduleValue}
                onChangeText={setRescheduleValue}
                placeholder="2027-01-15T10:00:00+03:00"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                style={[styles.rescheduleInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface }]}
              />
              <View style={styles.rescheduleActions}>
                <Button variant="secondary" onPress={() => { setReschedulingBooking(null); setRescheduleValue(""); }}>Close</Button>
                <Button variant="primary" disabled={rescheduleBusy || !rescheduleValue.trim()} onPress={() => void submitCustomerReschedule()}>
                  {rescheduleBusy ? "Saving…" : "Save new time"}
                </Button>
              </View>
            </View> : null}
            {reviewingBooking ? <View style={[styles.reschedulePanel, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Leave a verified review</Text>
              <Text style={[styles.description, { color: colors.textSecondary }]}>Your review will be linked to completed booking {reviewingBooking.bookingReference}.</Text>
              <View style={styles.ratingRow}>
                {[1,2,3,4,5].map(value=><Button key={value} variant={reviewRating===value?"primary":"secondary"} onPress={()=>setReviewRating(value)}>{String(value)} ★</Button>)}
              </View>
              <TextInput
                accessibilityLabel="Review text"
                value={reviewBody}
                onChangeText={setReviewBody}
                maxLength={1200}
                multiline
                placeholder="Share your experience…"
                placeholderTextColor={colors.muted}
                style={[styles.reviewInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.surface }]}
              />
              <View style={styles.rescheduleActions}>
                <Button variant="secondary" onPress={()=>setReviewingBooking(null)}>Close</Button>
                <Button variant="primary" disabled={reviewBusy} onPress={()=>void submitMobileReview()}>{reviewBusy?"Publishing…":"Publish review"}</Button>
              </View>
            </View> : null}
            <BookingDetailDrawer
              booking={selectedBooking ? {
                status: selectedBooking.status,
                bookingReference: selectedBooking.bookingReference,
                startsAt: selectedBooking.startsAt,
                endsAt: selectedBooking.endsAt,
                holdExpiresAt: selectedBooking.holdExpiresAt,
                cancelledAt: selectedBooking.cancelledAt,
                cancelReason: selectedBooking.cancelReason,
                refundStatus: selectedBooking.refundStatus,
                serviceName: selectedBooking.serviceItem?.name,
                locationName: selectedBooking.location?.name,
              } : null}
              visible={Boolean(selectedBooking)}
              onClose={() => setSelectedBooking(null)}
            />
          </View>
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
  emptyState: { marginTop: 22, padding: 23, borderRadius: 18, borderWidth: 1, gap: 12 },
  bookingList: { gap: 13, paddingBottom: 20 },
  reschedulePanel: { padding: 15, borderRadius: 18, borderWidth: 1, gap: 10 },
  rescheduleInput: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 12 },
  reviewInput: { minHeight: 90, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 12, textAlignVertical: "top" },
  ratingRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  rescheduleActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  bookingSkeleton: { height: 142, borderRadius: 20, borderWidth: 1 },
  profileAction: { alignSelf: "flex-start", color: "#0D9488", fontSize: 12, fontFamily: "Manrope_700Bold", paddingVertical: 12 },
});
