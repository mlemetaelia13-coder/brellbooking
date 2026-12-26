import { useState } from "react";
import { Link, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { AuthShell } from "../src/components/auth-shell";
import { GoogleAuthButton } from "../src/components/google-auth-button";
import { authPost, type AuthResult, storeAuthSession } from "../src/auth/auth-client";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../src/theme/theme-provider";
import { AppSymbol } from "../src/components/app-symbol";

export default function LoginScreen() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function login() {
    setBusy(true);
    setError("");
    try {
      const session = await authPost<AuthResult>("auth/login", { email, password, platform: "mobile" });
      await storeAuthSession(session);
      router.replace("/workspace");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to sign in.";
      if (message.toLowerCase().includes("verify your email")) {
        router.push({ pathname: "/verify-email", params: { email } });
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell eyebrow="WELCOME BACK" title="Welcome back to BrellBook" subtitle="Access your travel, bookings and workspace.">
      <GoogleAuthButton accountType="CUSTOMER" label="Continue with Google" onSuccess={() => router.replace("/workspace")} onError={setError} />
      <View style={styles.divider}><View style={[styles.line, { backgroundColor: colors.border }]} /><Text style={[styles.or, { color: colors.textSecondary }]}>or continue with email</Text><View style={[styles.line, { backgroundColor: colors.border }]} /></View>
      <Text style={[styles.label, { color: colors.textPrimary }]}>Email Address</Text>
      <View style={[styles.inputWrap, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <AppSymbol name="profile" color={colors.muted} size={16} theme={theme} />
        <TextInput autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.textPrimary }]} />
      </View>
      <Text style={[styles.label, { color: colors.textPrimary }]}>Password</Text>
      <View style={[styles.inputWrap, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <AppSymbol name="settings" color={colors.muted} size={16} theme={theme} />
        <TextInput secureTextEntry={!showPassword} autoComplete="current-password" value={password} onChangeText={setPassword} placeholder="Your password" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.textPrimary }]} />
        <Pressable onPress={() => setShowPassword((value) => !value)}><Text style={{ color: colors.primary, fontSize: 11 }}>{showPassword ? "Hide" : "Show"}</Text></Pressable>
      </View>
      <View style={styles.forgotRow}><Link href="/reset-password" style={{ color: colors.primary, fontSize: 11, fontWeight: "700" }}>Forgot password?</Link></View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable disabled={busy || !email || !password} onPress={() => void login()} style={[styles.primary, (busy || !email || !password) ? styles.disabled : null]}><Text style={styles.primaryText}>{busy ? "Signing in…" : "Sign In"}</Text></Pressable>
      <Text style={[styles.footer, { color: colors.textSecondary }]}>Don&apos;t have an account? <Link href="/signup" style={{ color: colors.primary, fontWeight: "700" }}>Create account</Link></Text>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  divider: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 20 },
  line: { height: 1, flex: 1 },
  or: { fontSize: 10, fontFamily: "Manrope_500Medium" },
  label: { marginBottom: 7, marginTop: 11, fontSize: 11, fontFamily: "Manrope_700Bold" },
  inputWrap: { minHeight: 45, borderRadius: 9, borderWidth: 1, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 9 },
  input: { flex: 1, minWidth: 0, fontSize: 12, fontFamily: "Manrope_500Medium" },
  forgotRow: { alignItems: "flex-end", marginTop: 11 },
  primary: { minHeight: 45, borderRadius: 9, marginTop: 20, backgroundColor: "#0D9488", alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Manrope_700Bold" },
  disabled: { opacity: 0.5 },
  footer: { marginTop: 19, textAlign: "center", fontSize: 11, fontFamily: "Manrope_500Medium" },
  error: { color: "#DC2626", marginTop: 12, fontSize: 11, lineHeight: 16 },
});
