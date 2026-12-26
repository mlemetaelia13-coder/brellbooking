import { useEffect, useState } from "react";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput } from "react-native";
import { AuthShell } from "../src/components/auth-shell";
import { authPost } from "../src/auth/auth-client";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../src/theme/theme-provider";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const [email, setEmail] = useState(Array.isArray(params.email) ? params.email[0] : params.email || "");
  const [code, setCode] = useState("");
  const [requested, setRequested] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!email) setEmail(Array.isArray(params.email) ? params.email[0] : params.email || "");
  }, [email, params.email]);

  async function requestCode() {
    setError("");
    try {
      await authPost("auth/forgot-password", { email });
      setRequested(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to request a reset code.");
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await authPost("auth/reset-password", { email, code, newPassword: password });
      router.replace("/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reset your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell eyebrow="ACCOUNT RECOVERY" title="Reset your password" subtitle="Enter the recovery code sent to your email and choose a new password.">
      <Text style={[styles.label, { color: colors.textPrimary }]}>Email Address</Text>
      <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.textPrimary }]} />
      {!requested ? (
        <Pressable onPress={() => void requestCode()} disabled={!email} style={[styles.primary, !email && styles.disabled]}><Text style={styles.primaryText}>Send reset code</Text></Pressable>
      ) : (
      <>
      <Text style={[styles.label, { color: colors.textPrimary }]}>6-Digit Reset Code</Text>
      <TextInput value={code} onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6} style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.textPrimary, letterSpacing: 8 }]} />
      <Text style={[styles.label, { color: colors.textPrimary }]}>New Password</Text>
      <TextInput value={password} onChangeText={setPassword} secureTextEntry style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.textPrimary }]} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable onPress={() => void submit()} disabled={busy || code.length !== 6 || password.length < 10} style={[styles.primary, (busy || code.length !== 6 || password.length < 10) ? styles.disabled : null]}><Text style={styles.primaryText}>{busy ? "Saving…" : "Reset Password"}</Text></Pressable>
      </>
      )}
      <Text style={[styles.footer, { color: colors.textSecondary }]}><Link href="/login" style={{ color: colors.primary, fontWeight: "700" }}>Back to sign in</Link></Text>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: 14, marginBottom: 6, fontSize: 11, fontFamily: "Manrope_700Bold" },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, fontSize: 12, fontFamily: "Manrope_500Medium" },
  primary: { minHeight: 44, borderRadius: 9, marginTop: 21, backgroundColor: "#0D9488", alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Manrope_700Bold" },
  disabled: { opacity: 0.5 },
  error: { marginTop: 12, fontSize: 11, color: "#DC2626" },
  footer: { textAlign: "center", marginTop: 18, fontSize: 11 },
});
