import { useState } from "react";
import { Link, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Eye, EyeOff } from "lucide-react-native";
import { AuthShell } from "../src/components/auth-shell";
import { GoogleAuthButton } from "../src/components/google-auth-button";
import { authPost } from "../src/auth/auth-client";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../src/theme/theme-provider";

type AccountType = "CUSTOMER" | "BUSINESS_OPERATOR";

export default function SignupScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [accountType, setAccountType] = useState<AccountType>("CUSTOMER");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+255");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createAccount() {
    setBusy(true);
    setError("");
    try {
      await authPost("auth/register", {
        fullName,
        email,
        phone: phone.trim() === "+255" ? undefined : phone.trim(),
        password,
        accountType,
      });
      router.push({ pathname: "/verify-email", params: { email } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create your account.");
    } finally {
      setBusy(false);
    }
  }

  const strength = password.length >= 14 && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)
    ? "Strong"
    : password.length >= 10 && /[0-9]/.test(password) ? "Good" : password.length ? "Weak" : "—";

  return (
    <AuthShell eyebrow="GET STARTED" title="Create your workspace" subtitle="Join as a customer, travel agency or business operator.">
      <View style={[styles.segment, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
        {([{ key: "CUSTOMER", label: "Customer" }, { key: "BUSINESS_OPERATOR", label: "Business / Agency" }] as const).map((item) => (
          <Pressable key={item.key} onPress={() => setAccountType(item.key)} style={[styles.segmentItem, accountType === item.key ? styles.segmentActive : null]}>
            <Text style={[styles.segmentText, { color: accountType === item.key ? "#FFFFFF" : colors.textSecondary }]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <GoogleAuthButton accountType={accountType} label="Sign up with Google" onSuccess={() => router.replace("/workspace")} onError={setError} />
      <View style={styles.divider}><View style={[styles.line, { backgroundColor: colors.border }]} /><Text style={[styles.or, { color: colors.textSecondary }]}>or register with email</Text><View style={[styles.line, { backgroundColor: colors.border }]} /></View>
      <Field label="Full Name" value={fullName} onChange={setFullName} placeholder="Your full name" colors={colors} />
      <Field label="Work or Personal Email" value={email} onChange={setEmail} placeholder="you@example.com" keyboardType="email-address" colors={colors} />
      <Field label="Phone Number (optional)" value={phone} onChange={setPhone} placeholder="+255 754 000 000" keyboardType="phone-pad" colors={colors} />
      <Field
        label="Create Password"
        value={password}
        onChange={setPassword}
        placeholder="At least 10 characters"
        secure
        showSecure={showPassword}
        onToggleSecure={() => setShowPassword((value) => !value)}
        colors={colors}
      />
      <Text style={[styles.strength, { color: colors.textSecondary }]}>Password strength: <Text style={{ color: colors.textPrimary, fontWeight: "700" }}>{strength}</Text></Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable disabled={busy || fullName.length < 2 || !email || password.length < 10} onPress={() => void createAccount()} style={[styles.primary, (busy || fullName.length < 2 || !email || password.length < 10) ? styles.disabled : null]}><Text style={styles.primaryText}>{busy ? "Creating account…" : "Create Account"}</Text></Pressable>
      <Text style={[styles.footer, { color: colors.textSecondary }]}>Already have an account? <Link href="/login" style={{ color: colors.primary, fontWeight: "700" }}>Sign in</Link></Text>
    </AuthShell>
  );
}

function Field({ label, value, onChange, placeholder, keyboardType, secure, showSecure, onToggleSecure, colors }: {
  label: string; value: string; onChange: (value: string) => void; placeholder: string;
  keyboardType?: "default" | "email-address" | "phone-pad";
  secure?: boolean;
  showSecure?: boolean;
  onToggleSecure?: () => void;
  colors: ReturnType<typeof getMobileTheme>["colors"];
}) {
  return (
    <View style={{ marginTop: 13 }}>
      <Text style={[styles.fieldLabel, { color: colors.textPrimary }]}>{label}</Text>
      <View style={[styles.fieldWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          keyboardType={keyboardType || "default"}
          autoCapitalize="none"
          secureTextEntry={secure && !showSecure}
          style={[styles.fieldInput, { color: colors.textPrimary }]}
        />
        {secure && onToggleSecure ? (
          <Pressable
            onPress={onToggleSecure}
            accessibilityRole="button"
            accessibilityLabel={showSecure ? "Hide password" : "Show password"}
            hitSlop={8}
          >
            {showSecure ? <EyeOff size={17} color={colors.muted} /> : <Eye size={17} color={colors.muted} />}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: "row", borderWidth: 1, borderRadius: 24, padding: 4, marginBottom: 17 },
  segmentItem: { flex: 1, minHeight: 37, borderRadius: 20, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  segmentActive: { backgroundColor: "#0D9488" },
  segmentText: { fontFamily: "Manrope_700Bold", fontSize: 10, textAlign: "center" },
  divider: { flexDirection: "row", alignItems: "center", gap: 9, marginVertical: 18 },
  line: { height: 1, flex: 1 },
  or: { fontSize: 10, fontFamily: "Manrope_500Medium" },
  fieldLabel: { fontSize: 11, fontFamily: "Manrope_700Bold", marginBottom: 6 },
  fieldWrap: { minHeight: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 8 },
  fieldInput: { flex: 1, minWidth: 0, minHeight: 40, fontSize: 12, fontFamily: "Manrope_500Medium" },
  strength: { marginTop: 7, fontSize: 10, fontFamily: "Manrope_500Medium" },
  primary: { minHeight: 44, borderRadius: 9, marginTop: 19, backgroundColor: "#0D9488", alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Manrope_700Bold" },
  disabled: { opacity: 0.5 },
  footer: { marginTop: 17, fontSize: 11, textAlign: "center" },
  error: { color: "#DC2626", marginTop: 11, fontSize: 11, lineHeight: 16 },
});
