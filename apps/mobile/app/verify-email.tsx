import { useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { AuthShell } from "../src/components/auth-shell";
import { authPost, type AuthResult, storeAuthSession } from "../src/auth/auth-client";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../src/theme/theme-provider";

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const email = Array.isArray(params.email) ? params.email[0] : params.email || "";
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const refs = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [remaining, setRemaining] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  function fill(value: string) {
    const values = value.replace(/\D/g, "").slice(0, 6).split("");
    setDigits(Array.from({ length: 6 }, (_, index) => values[index] || ""));
    refs.current[Math.min(values.length, 5)]?.focus();
  }

  function change(index: number, value: string) {
    if (value.length > 1) return fill(value);
    const digit = value.replace(/\D/g, "").slice(-1);
    setDigits((old) => old.map((item, i) => i === index ? digit : item));
    if (digit && index < 5) refs.current[index + 1]?.focus();
  }

  async function verify() {
    setBusy(true);
    setError("");
    try {
      const session = await authPost<AuthResult>("auth/verify-email", { email, code: digits.join(""), platform: "mobile" });
      await storeAuthSession(session);
      router.replace("/workspace");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify your email.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    try {
      await authPost("auth/resend-otp", { email });
      setRemaining(60);
      setDigits(["", "", "", "", "", ""]);
      refs.current[0]?.focus();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to resend your code.");
    }
  }

  return (
    <AuthShell eyebrow="SECURITY CHALLENGE" title="Verify your email" subtitle="We sent a 6-digit verification code to your inbox.">
      <View style={styles.icon}><Text style={styles.iconText}>✉</Text></View>
      <Text style={[styles.message, { color: colors.textSecondary }]}>Verification code sent to</Text>
      <Text style={[styles.email, { color: colors.textPrimary }]}>{email}</Text>
      <View style={styles.codeRow}>
        {digits.map((digit, index) => (
          <TextInput
            key={index}
            ref={(element) => { refs.current[index] = element; }}
            accessibilityLabel={`Verification digit ${index + 1}`}
            keyboardType="number-pad"
            textContentType={index === 0 ? "oneTimeCode" : "none"}
            maxLength={index === 0 ? 6 : 1}
            value={digit}
            onChangeText={(value) => change(index, value)}
            onKeyPress={({ nativeEvent }) => {
              if (nativeEvent.key === "Backspace" && !digits[index] && index > 0) refs.current[index - 1]?.focus();
            }}
            style={[styles.codeInput, { borderColor: digit ? colors.primary : colors.border, backgroundColor: colors.surface, color: colors.textPrimary }]}
          />
        ))}
      </View>
      <View style={styles.resendRow}>
        <Text style={{ color: colors.textSecondary, fontSize: 11 }}>↻ </Text>
        {remaining > 0
          ? <Text style={{ color: colors.textSecondary, fontSize: 11 }}>Resend code in <Text style={{ color: colors.primary, fontWeight: "700" }}>{String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}</Text></Text>
          : <Pressable onPress={() => void resend()}><Text style={{ color: colors.primary, fontWeight: "700", fontSize: 11 }}>Resend code</Text></Pressable>}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable disabled={busy || digits.join("").length !== 6} onPress={() => void verify()} style={[styles.primary, (busy || digits.join("").length !== 6) ? styles.disabled : null]}><Text style={styles.primaryText}>{busy ? "Verifying…" : "Verify & Continue"}</Text></Pressable>
      <Text style={[styles.footer, { color: colors.textSecondary }]}>Need help? <Link href="/login" style={{ color: colors.primary, fontWeight: "700" }}>Contact support</Link></Text>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  icon: { width: 58, height: 58, borderRadius: 18, alignSelf: "center", marginBottom: 16, backgroundColor: "#0D94881A", alignItems: "center", justifyContent: "center" },
  iconText: { fontSize: 28, color: "#0D9488" },
  message: { textAlign: "center", fontSize: 11 },
  email: { marginTop: 5, textAlign: "center", fontSize: 12, fontWeight: "700" },
  codeRow: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 23 },
  codeInput: { width: 43, height: 52, borderWidth: 1, borderRadius: 9, textAlign: "center", fontSize: 21, fontFamily: "Manrope_700Bold" },
  resendRow: { marginTop: 20, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  primary: { minHeight: 45, borderRadius: 9, marginTop: 23, backgroundColor: "#0D9488", alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Manrope_700Bold" },
  disabled: { opacity: 0.5 },
  error: { color: "#DC2626", marginTop: 11, fontSize: 11, textAlign: "center" },
  footer: { marginTop: 18, fontSize: 11, textAlign: "center" },
});
