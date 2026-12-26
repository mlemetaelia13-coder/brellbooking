import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from "react-native";
import * as AuthSession from "expo-auth-session";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { authPost, storeAuthSession, type AuthResult } from "../auth/auth-client";

WebBrowser.maybeCompleteAuthSession();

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
      {busy ? <ActivityIndicator size="small" color="#0D9488" /> : <Text style={styles.google}>G</Text>}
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
