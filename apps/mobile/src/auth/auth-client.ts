import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const API_BASE = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000")
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");
const REFRESH_TOKEN_KEY = "brellbook.refresh-token.v1";

export type AuthResult = {
  accessToken: string;
  refreshToken: string;
  tokenType?: "Bearer";
  expiresIn?: number;
  user: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    avatarUrl: string | null;
    accountType: "CUSTOMER" | "BUSINESS_OPERATOR";
    emailVerifiedAt: string | null;
  };
};

let accessToken: string | null = null;

async function readRefreshToken(): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function storeAuthSession(session: AuthResult): Promise<void> {
  accessToken = session.accessToken;
  if (Platform.OS !== "web") {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, session.refreshToken, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
}

export async function clearAuthSession(): Promise<void> {
  accessToken = null;
  if (Platform.OS !== "web") {
    try {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      // A missing secure-storage entry is already a signed-out state.
    }
  }
}

type ApiError = { message?: string | { message?: string; code?: string } | string[]; error?: string };

async function parseResponse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & ApiError;
  if (!response.ok) {
    const message = Array.isArray(body.message)
      ? body.message.join(", ")
      : typeof body.message === "object"
        ? body.message.message || body.message.code || "Request was rejected."
        : body.message || body.error || "Request failed. Please try again.";
    throw new Error(message);
  }
  return body;
}

function needsAuthentication(endpoint: string): boolean {
  return endpoint.startsWith("organizations/") ||
    endpoint.startsWith("business/") ||
    endpoint.startsWith("notifications/") ||
    endpoint.startsWith("customer/") ||
    endpoint === "auth/me";
}

async function ensureAccessToken(): Promise<void> {
  if (Platform.OS !== "web" && !accessToken) await refreshSession();
}

export async function authPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const endpoint = path.replace(/^\//, "");
  const requiresAuth = needsAuthentication(endpoint);
  if (requiresAuth) await ensureAccessToken();

  const send = () => fetch(`${API_BASE}/api/${endpoint}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(requiresAuth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(body),
  });

  let response = await send();
  if (requiresAuth && Platform.OS !== "web" && response.status === 401 && await refreshSession()) {
    response = await send();
  }
  return parseResponse<T>(response);
}

export async function authPatch<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const endpoint = path.replace(/^\//, "");
  const requiresAuth = needsAuthentication(endpoint);
  if (requiresAuth) await ensureAccessToken();

  const send = () => fetch(`${API_BASE}/api/${endpoint}`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(requiresAuth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(body),
  });

  let response = await send();
  if (requiresAuth && Platform.OS !== "web" && response.status === 401 && await refreshSession()) {
    response = await send();
  }
  return parseResponse<T>(response);
}

async function refreshSession(): Promise<boolean> {
  const refreshToken = await readRefreshToken();
  if (!refreshToken) return false;
  try {
    const response = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken, platform: "mobile" }),
    });
    if (response.status === 401) {
      await clearAuthSession();
      return false;
    }
    if (!response.ok) return false;
    const session = await parseResponse<AuthResult>(response);
    await storeAuthSession(session);
    return true;
  } catch {
    // Keep the refresh token during transient network/server errors.
    return false;
  }
}

export async function authGet<T>(path: string): Promise<T> {
  const endpoint = path.replace(/^\//, "");
  const requiresAuth = needsAuthentication(endpoint);
  if (requiresAuth) await ensureAccessToken();

  const send = (token: string | null) =>
    fetch(`${API_BASE}/api/${endpoint}`, {
      credentials: "include",
      headers: requiresAuth && token ? { Authorization: `Bearer ${token}` } : {},
    });

  let response = await send(accessToken);
  if (requiresAuth && response.status === 401 && Platform.OS !== "web" && await refreshSession()) {
    response = await send(accessToken);
  }
  return parseResponse<T>(response);
}

export async function signOutSession(): Promise<void> {
  const refreshToken = await readRefreshToken();
  try {
    await authPost("auth/logout", refreshToken ? { refreshToken } : {});
  } catch {
    // A network failure must not prevent local sign-out.
  } finally {
    await clearAuthSession();
  }
}
