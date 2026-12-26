import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from "react-native";
import Svg, { Path } from "react-native-svg";
import * as AuthSession from "expo-auth-session";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { authPost, storeAuthSession, type AuthResult } from "../auth/auth-client";

WebBrowser.maybeCompleteAuthSession();

function GoogleMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" accessible={false}>
      <Path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.62v3h3.87c2.27-2.09 3.57-5.16 3.57-8.86Z" />
      <Path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.95-2.92l-3.87-3c-1.08.72-2.46 1.14-4.08 1.14-3.13 0-5.78-2.11-6.73-4.95H1.27v3.09A12 12 0 0 0 12 24Z" />
      <Path fill="#FBBC05" d="M5.27 14.27A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.55.37-2.27V6.64H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.36l4-3.09Z" />
      <Path fill="#EA4335" d="M12 4.78c1.77 0 3.35.61 4.6 1.81l3.45-3.45C17.95 1.17 15.24 0 12 0A12 12 0 0 0 1.27 6.64l4 3.09c.95-2.84 3.6-4.95 6.73-4.95Z" />
    </Svg>
  );
}

const discovery = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
};

export function GoogleAuthButton({
  accountType,
  onSuccess,
  onError,
  label,
}: {
  accountType: "CUSTOMER" | "BUSINESS_OPERATOR";
  onSuccess: () => void;
  onError: (message: string) => void;
  label: string;
}) {
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState("");
  const successRef = useRef(onSuccess);
  const errorRef = useRef(onError);
  useEffect(() => {
    let active = true;
    void Crypto.getRandomBytesAsync(32).then((bytes) => {
      const value = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (active) setNonce(value);
    }).catch(() => {
      if (active) errorRef.current("Unable to generate a secure Google sign-in nonce.");
    });
    return () => { active = false; };
  }, []);
  successRef.current = onSuccess;
  errorRef.current = onError;

  const clientId = Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
    : Platform.OS === "android"
      ? process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID
      : process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  const redirectUri = AuthSession.makeRedirectUri({ scheme: "brellbook" });
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: clientId || process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "",
      redirectUri,
      responseType: AuthSession.ResponseType.IdToken,
      scopes: ["openid", "email", "profile"],
      extraParams: { prompt: "select_account", nonce },
    },
    discovery,
  );

  useEffect(() => {
    let active = true;
    async function complete() {
      if (response?.type !== "success") return;
      const idToken = response.params.id_token;
      if (!idToken) {
        errorRef.current("Google did not return an ID token.");
        return;
      }
      setBusy(true);
      try {
        const session = await authPost<AuthResult>("auth/google/token", {
          idToken,
          nonce,
          accountType,
          platform: "mobile",
        });
        await storeAuthSession(session);
        if (active) successRef.current();
      } catch (error) {
        if (active) errorRef.current(error instanceof Error ? error.message : "Google sign-in failed.");
      } finally {
        if (active) setBusy(false);
      }
    }
    void complete();
    return () => { active = false; };
  }, [response, accountType, nonce]);

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!request || !nonce || busy}
      onPress={async () => {
        onError("");
        setBusy(true);
        try {
          const result = await promptAsync();
          if (result.type !== "success") setBusy(false);
        } catch (error) {
          onError(error instanceof Error ? error.message : "Unable to open Google sign-in.");
          setBusy(false);
        }
      }}
      style={({ pressed }) => [styles.button, pressed ? styles.pressed : null, (!request || !nonce || busy) ? styles.disabled : null]}
    >
      {busy ? <ActivityIndicator size="small" color="#0D9488" /> : <GoogleMark />}
      <Text style={styles.label}>{busy ? "Connecting…" : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 11 },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.55 },
  google: { fontSize: 18, fontWeight: "800", color: "#4285F4" },
  label: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
});
