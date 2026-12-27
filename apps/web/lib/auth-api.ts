export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

// Browser authentication calls stay on the web origin. The Next.js API proxy
// forwards them to the API and keeps httpOnly session cookies first-party.
const AUTH_API_BASE = "";

// Parallel workspace requests must never rotate the same refresh token twice.
// Track the session generation as well: late 401 responses from requests that
// started before a successful refresh should reuse that refresh, not rotate again.
let sessionGeneration = 0;
let refreshAttemptedForGeneration: number | null = null;
let refreshInFlight: Promise<boolean> | null = null;

function apiPath(path: string): string {
  return path.startsWith("/") ? path.slice(1) : path;
}

function markSessionEstablished(): void {
  sessionGeneration += 1;
  refreshAttemptedForGeneration = null;
}

function refreshSessionForGeneration(generation: number): Promise<boolean> {
  if (sessionGeneration !== generation) return Promise.resolve(true);
  if (refreshInFlight) return refreshInFlight;
  if (refreshAttemptedForGeneration === generation) return Promise.resolve(false);

  refreshAttemptedForGeneration = generation;
  refreshInFlight = fetch(`${AUTH_API_BASE}/api/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ platform: "web" }),
    cache: "no-store",
  })
    .then((response) => {
      if (response.ok) {
        sessionGeneration += 1;
        refreshAttemptedForGeneration = null;
      }
      return response.ok;
    })
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

type ApiErrorBody = { message?: string | string[] | { message?: string; code?: string }; error?: string };

export async function authPost<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const normalizedPath = apiPath(path);
  const response = await fetch(`${AUTH_API_BASE}/api/${normalizedPath}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = (await response.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!response.ok) {
    const message = Array.isArray(result.message)
      ? result.message.join(", ")
      : typeof result.message === "object"
        ? result.message.message || result.message.code || "Request was rejected."
        : result.message || result.error || "Something went wrong. Please try again.";
    throw new Error(message);
  }

  if (["auth/login", "auth/verify-email", "auth/google/token"].includes(normalizedPath)) {
    markSessionEstablished();
  }
  return result;
}

export async function authGet<T>(path: string): Promise<T> {
  const url = `${AUTH_API_BASE}/api/${apiPath(path)}`;
  const generationAtRequest = sessionGeneration;
  const send = () => fetch(url, {
    credentials: "include",
    cache: "no-store",
  });

  let response = await send();
  if (response.status === 401) {
    const refreshed = await refreshSessionForGeneration(generationAtRequest);
    if (refreshed) response = await send();
  }

  const result = (await response.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!response.ok) {
    const message = Array.isArray(result.message)
      ? result.message.join(", ")
      : typeof result.message === "object"
        ? result.message.message || result.message.code || "Request was rejected."
        : result.message || result.error || "Unable to load this page.";
    throw new Error(message);
  }
  return result;
}

export async function authPatch<T>(path: string, body: Record<string, unknown>, extraHeaders: Record<string, string> = {}): Promise<T> {
  const url = "/api/" + apiPath(path);
  const generationAtRequest = sessionGeneration;
  const send = () => fetch(url, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  let response = await send();
  if (response.status === 401) {
    const refreshed = await refreshSessionForGeneration(generationAtRequest);
    if (refreshed) response = await send();
  }
  const result = (await response.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!response.ok) {
    const message = Array.isArray(result.message)
      ? result.message.join(", ")
      : typeof result.message === "object"
        ? result.message.message || result.message.code || "Request was rejected."
        : result.message || result.error || "Unable to update this item.";
    throw new Error(message);
  }
  return result;
}


export async function authDelete<T>(path: string): Promise<T> {
  const url = "/api/" + apiPath(path);
  const generationAtRequest = sessionGeneration;
  const send = () => fetch(url, { method: "DELETE", credentials: "include", cache: "no-store" });
  let response = await send();
  if (response.status === 401) {
    const refreshed = await refreshSessionForGeneration(generationAtRequest);
    if (refreshed) response = await send();
  }
  const result = (await response.json().catch(() => ({}))) as T & ApiErrorBody;
  if (!response.ok) {
    const message = Array.isArray(result.message) ? result.message.join(", ") : result.message || result.error || "Unable to delete this item.";
    throw new Error(String(message));
  }
  return result;
}
