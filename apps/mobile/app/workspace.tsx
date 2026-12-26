import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Building2, ChevronDown, CircleUserRound, LogOut, Plus, ShieldCheck } from "lucide-react-native";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../src/theme/theme-provider";
import { BrellBookIcon } from "../src/components/brellbook-icon";
import { ThemeToggle } from "../src/components/theme-toggle";
import { authGet, authPost, signOutSession } from "../src/auth/auth-client";

type Workspace = {
  organization: { id: string; name: string; slug: string; type: "BUSINESS" | "AGENCY" };
  role?: string;
  accessMode: "DIRECT" | "AGENCY";
  agencyOrganization?: { name: string };
  delegatedPermissions?: string[];
};
type WorkspaceList = { personal: { id: string; name: string }; organizations: Workspace[]; agencyManagedClients: Workspace[] };

export default function WorkspaceScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [data, setData] = useState<WorkspaceList | null>(null);
  const [selected, setSelected] = useState("personal");
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [type, setType] = useState<"BUSINESS" | "AGENCY">("BUSINESS");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await authGet<WorkspaceList>("organizations/mine"));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to load workspaces.";
      if (/authentication is required|session is no longer active|unauthorized/i.test(message)) {
        router.replace("/login");
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function activate(id: string | null) {
    try {
      await authPost("organizations/active", { organizationId: id });
      setSelected(id || "personal");
      setExpanded(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to switch workspace.");
    }
  }

  async function createWorkspace() {
    setError("");
    try {
      const created = await authPost<{ id: string }>("organizations", { name, slug, type });
      await load();
      await activate(created.id);
      setShowCreate(false);
      setName("");
      setSlug("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create workspace.");
    }
  }

  async function signOut() {
    await signOutSession();
    router.replace("/login");
  }

  const all = [...(data?.organizations || []), ...(data?.agencyManagedClients || [])];
  const active = all.find((item) => item.organization.id === selected);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <View style={styles.header}>
        <View style={styles.brand}><BrellBookIcon size={30} /><Text style={[styles.brandName, { color: colors.textPrimary }]}>BrellBook</Text></View>
        <View style={styles.headerActions}><ThemeToggle /><Pressable onPress={() => void signOut()} accessibilityRole="button" accessibilityLabel="Sign out" style={styles.signOut}><LogOut color={colors.textSecondary} size={18} /></Pressable></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.eyebrow, { color: colors.primary }]}>WORKSPACE SWITCHER</Text>
        <Text style={[styles.heading, { color: colors.textPrimary }]}>Where would you like to work?</Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>Switch between Personal, Businesses and Agency-managed clients.</Text>

        <View style={[styles.switcher, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
          <Pressable onPress={() => setExpanded((value) => !value)} style={styles.activeRow}>
            <View style={[styles.mainIcon, { backgroundColor: colors.surfaceSecondary }]}><Building2 color={colors.primary} size={20} /></View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.workspaceName, { color: colors.textPrimary }]}>{selected === "personal" ? "Personal" : active?.organization.name || "Selected workspace"}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{selected === "personal" ? "Customer account" : active?.accessMode === "AGENCY" ? "Agency-managed client" : active?.role || "Workspace"}</Text>
            </View>
            <ChevronDown color={colors.textSecondary} size={18} />
          </Pressable>
          {expanded ? (
            <View style={[styles.options, { borderTopColor: colors.border }]}>
              <WorkspaceOption label="Personal" detail="Customer bookings and saved places" active={selected === "personal"} icon="personal" colors={colors} onPress={() => void activate(null)} />
              {all.map((item) => (
                <WorkspaceOption
                  key={item.organization.id}
                  label={item.organization.name}
                  detail={item.accessMode === "AGENCY" ? `Managed by ${item.agencyOrganization?.name || "agency"}` : `${item.organization.type} · ${item.role}`}
                  active={selected === item.organization.id}
                  icon="business"
                  colors={colors}
                  onPress={() => void activate(item.organization.id)}
                />
              ))}
              {!loading && all.length === 0 ? <Text style={{ color: colors.textSecondary, fontSize: 11, padding: 12 }}>No business or agency workspaces yet.</Text> : null}
            </View>
          ) : null}
        </View>

        {active?.organization.type === "BUSINESS" ? (
          <Pressable onPress={() => router.push("/business")} style={[styles.primaryButton, { marginTop: 16 }]}>
            <Building2 color="#FFFFFF" size={17} /><Text style={styles.primaryText}>Manage business</Text>
          </Pressable>
        ) : null}
        <View style={styles.actions}>
          <Pressable onPress={() => setShowCreate((value) => !value)} style={styles.primaryButton}><Plus color="#FFFFFF" size={17} /><Text style={styles.primaryText}>Create workspace</Text></Pressable>
          <Pressable onPress={() => void load()} style={[styles.secondaryButton, { borderColor: colors.border }]}><Text style={[styles.secondaryText, { color: colors.textSecondary }]}>Refresh</Text></Pressable>
        </View>
        {showCreate ? (
          <View style={[styles.createCard, { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder }]}>
            <Text style={[styles.createTitle, { color: colors.textPrimary }]}>New workspace</Text>
            <TextInput value={name} onChangeText={setName} placeholder="Workspace name" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.surface }]} />
            <TextInput value={slug} onChangeText={(value) => setSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} autoCapitalize="none" placeholder="booking-url-slug" placeholderTextColor={colors.muted} style={[styles.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.surface }]} />
            <View style={styles.typeRow}>
              {(["BUSINESS", "AGENCY"] as const).map((value) => <Pressable key={value} onPress={() => setType(value)} style={[styles.typeChip, { borderColor: type === value ? colors.primary : colors.border, backgroundColor: type === value ? colors.primary : "transparent" }]}><Text style={{ color: type === value ? "#FFFFFF" : colors.textSecondary, fontSize: 10, fontWeight: "700" }}>{value}</Text></Pressable>)}
            </View>
            <Pressable onPress={() => void createWorkspace()} disabled={!name.trim() || slug.length < 3} style={[styles.primaryButton, (!name.trim() || slug.length < 3) && { opacity: 0.5 }]}><Text style={styles.primaryText}>Create and switch</Text></Pressable>
          </View>
        ) : null}
        {loading ? <Text style={[styles.meta, { color: colors.textSecondary, marginTop: 14 }]}>Loading workspaces…</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function WorkspaceOption({ label, detail, active, icon, colors, onPress }: {
  label: string; detail: string; active: boolean; icon: "personal" | "business";
  colors: ReturnType<typeof getMobileTheme>["colors"]; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.option, active && { backgroundColor: colors.primary + "16" }]}>
      {icon === "personal" ? <CircleUserRound size={19} color={colors.primary} /> : <Building2 size={19} color={colors.primary} />}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[styles.optionName, { color: colors.textPrimary }]}>{label}</Text>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      {active ? <ShieldCheck size={17} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { height: 58, paddingHorizontal: 19, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", alignItems: "center", gap: 9 },
  brandName: { fontSize: 16, fontFamily: "Manrope_800ExtraBold" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 11 },
  signOut: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19, borderWidth: 1, borderColor: "#64748B55" },
  content: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 40 },
  eyebrow: { fontSize: 10, fontFamily: "Manrope_800ExtraBold", letterSpacing: 1.6 },
  heading: { marginTop: 10, fontSize: 28, lineHeight: 35, fontFamily: "Manrope_800ExtraBold", letterSpacing: -0.8 },
  description: { marginTop: 7, fontSize: 12, lineHeight: 18, fontFamily: "Manrope_400Regular" },
  switcher: { marginTop: 24, borderRadius: 17, borderWidth: 1, overflow: "hidden" },
  activeRow: { minHeight: 71, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  mainIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  workspaceName: { fontSize: 13, fontFamily: "Manrope_700Bold" },
  meta: { marginTop: 3, fontSize: 10, fontFamily: "Manrope_500Medium" },
  options: { borderTopWidth: 1, padding: 8 },
  option: { minHeight: 59, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, borderRadius: 11 },
  optionName: { fontSize: 12, fontFamily: "Manrope_700Bold" },
  actions: { flexDirection: "row", gap: 9, marginTop: 17 },
  primaryButton: { minHeight: 43, paddingHorizontal: 14, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: "#0D9488" },
  primaryText: { color: "#FFFFFF", fontFamily: "Manrope_700Bold", fontSize: 11 },
  secondaryButton: { minHeight: 43, borderRadius: 10, borderWidth: 1, paddingHorizontal: 15, alignItems: "center", justifyContent: "center" },
  secondaryText: { fontSize: 11, fontFamily: "Manrope_700Bold" },
  createCard: { marginTop: 16, borderRadius: 16, borderWidth: 1, padding: 15, gap: 10 },
  createTitle: { fontSize: 13, fontFamily: "Manrope_700Bold" },
  input: { height: 42, borderRadius: 9, borderWidth: 1, paddingHorizontal: 10, fontSize: 12 },
  typeRow: { flexDirection: "row", gap: 8 },
  typeChip: { minHeight: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 13 },
  error: { marginTop: 15, color: "#DC2626", fontSize: 11, lineHeight: 16 },
});
