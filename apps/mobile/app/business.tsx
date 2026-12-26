import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft, Building2, MapPin, Plus, RefreshCw, Users } from "lucide-react-native";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../src/theme/theme-provider";
import { authGet, authPost } from "../src/auth/auth-client";

type Branch = { id: string; name: string; slug: string; city?: string | null; currency: string };
type Service = { id: string; name: string; durationMinutes: number; price: string; currency: string };
type Staff = { id: string; name: string; title?: string | null };

export default function BusinessManagementScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [tab, setTab] = useState<"branches" | "services" | "team">("branches");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [city, setCity] = useState("");
  const [currency, setCurrency] = useState("TZS");
  const [price, setPrice] = useState("");
  const [duration, setDuration] = useState("30");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [branchRows, serviceRows, staffRows] = await Promise.all([
        authGet<Branch[]>("business/locations"),
        authGet<Service[]>("business/services"),
        authGet<Staff[]>("business/staff"),
      ]);
      setBranches(branchRows);
      setServices(serviceRows);
      setStaff(staffRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load business data.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create() {
    setBusy(true);
    setError("");
    try {
      if (tab === "branches") {
        const branch = await authPost<Branch>("business/locations", { name, slug, city, currency });
        setBranches((rows) => [...rows, branch]);
        setName(""); setSlug(""); setCity("");
      } else if (tab === "services") {
        const service = await authPost<Service>("business/services", {
          name, price, currency, durationMinutes: Number(duration),
        });
        setServices((rows) => [...rows, service]);
        setName(""); setPrice("");
      } else {
        const member = await authPost<Staff>("business/staff", { name, title });
        setStaff((rows) => [...rows, member]);
        setName(""); setTitle("");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save changes.");
    } finally {
      setBusy(false);
    }
  }

  const heading = tab === "branches" ? "Branches" : tab === "services" ? "Services" : "Team members";
  const canCreate = tab === "branches" ? name.trim().length > 1 && slug.length > 2
    : tab === "services" ? name.trim().length > 1 && price.trim().length > 0
    : name.trim().length > 1;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}><ArrowLeft size={19} color={colors.textPrimary} /></Pressable>
        <View style={{ flex: 1 }}><Text style={[styles.title, { color: colors.textPrimary }]}>Business workspace</Text><Text style={[styles.sub, { color: colors.textSecondary }]}>Quick management</Text></View>
        <Pressable onPress={() => void load()} style={styles.back}><RefreshCw size={17} color={colors.textSecondary} /></Pressable>
      </View>
      <View style={styles.tabs}>
        {([["branches", MapPin], ["services", Building2], ["team", Users]] as const).map(([value, Icon]) => (
          <Pressable key={value} onPress={() => setTab(value)} style={[styles.tab, { backgroundColor: tab === value ? colors.primary : colors.surfaceSecondary }]}>
            <Icon size={15} color={tab === value ? "#FFFFFF" : colors.textSecondary} />
            <Text style={{ color: tab === value ? "#FFFFFF" : colors.textSecondary, fontSize: 10, fontWeight: "700" }}>{value.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{heading}</Text>
        {tab === "branches" ? branches.map((item) => <View key={item.id} style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.itemName, { color: colors.textPrimary }]}>{item.name}</Text><Text style={[styles.meta, { color: colors.textSecondary }]}>{item.city || item.slug} · {item.currency}</Text></View>) : null}
        {tab === "services" ? services.map((item) => <View key={item.id} style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.itemName, { color: colors.textPrimary }]}>{item.name}</Text><Text style={[styles.meta, { color: colors.textSecondary }]}>{item.durationMinutes} min · {item.currency} {Number(item.price).toLocaleString()}</Text></View>) : null}
        {tab === "team" ? staff.map((item) => <View key={item.id} style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.itemName, { color: colors.textPrimary }]}>{item.name}</Text><Text style={[styles.meta, { color: colors.textSecondary }]}>{item.title || "Team member"}</Text></View>) : null}
        <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.itemName, { color: colors.textPrimary }]}>Add {tab === "branches" ? "branch" : tab === "services" ? "service" : "team member"}</Text>
          <TextInput value={name} onChangeText={setName} placeholder={tab === "branches" ? "Branch name" : tab === "services" ? "Service name" : "Full name"} placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} />
          {tab === "branches" ? <>
            <TextInput value={slug} onChangeText={(value) => setSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} autoCapitalize="none" placeholder="booking-url-slug" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} />
            <TextInput value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} />
            <TextInput value={currency} onChangeText={setCurrency} autoCapitalize="characters" placeholder="Currency (TZS)" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} />
          </> : null}
          {tab === "services" ? <>
            <TextInput value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="Price" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} />
            <TextInput value={duration} onChangeText={setDuration} keyboardType="number-pad" placeholder="Duration minutes" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} />
            <TextInput value={currency} onChangeText={setCurrency} autoCapitalize="characters" placeholder="Currency (TZS)" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} />
          </> : null}
          {tab === "team" ? <TextInput value={title} onChangeText={setTitle} placeholder="Role or title" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, backgroundColor: colors.canvas, color: colors.textPrimary }]} /> : null}
          <Pressable onPress={() => void create()} disabled={!canCreate || busy} style={[styles.create, (!canCreate || busy) && { opacity: 0.45 }]}><Plus size={17} color="#FFFFFF" /><Text style={styles.createText}>{busy ? "Saving…" : "Add " + (tab === "branches" ? "branch" : tab === "services" ? "service" : "member")}</Text></Pressable>
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {busy ? <Text style={[styles.meta, { color: colors.textSecondary }]}>Loading…</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { height: 62, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", gap: 11 },
  back: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#64748B55" },
  title: { fontSize: 15, fontWeight: "800" },
  sub: { marginTop: 2, fontSize: 10 },
  tabs: { flexDirection: "row", gap: 7, paddingHorizontal: 17, paddingVertical: 10 },
  tab: { flex: 1, minHeight: 37, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  content: { padding: 17, gap: 9, paddingBottom: 36 },
  sectionTitle: { fontSize: 19, fontWeight: "800", marginBottom: 5 },
  item: { minHeight: 61, borderWidth: 1, borderRadius: 13, padding: 12, justifyContent: "center" },
  itemName: { fontSize: 12, fontWeight: "800" },
  meta: { marginTop: 3, fontSize: 10 },
  form: { marginTop: 13, padding: 14, borderWidth: 1, borderRadius: 16, gap: 10 },
  input: { minHeight: 42, borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, fontSize: 12 },
  create: { minHeight: 43, borderRadius: 11, backgroundColor: "#0D9488", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7 },
  createText: { color: "#FFFFFF", fontWeight: "800", fontSize: 11 },
  error: { marginTop: 10, color: "#DC2626", fontSize: 11 },
});
