export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

// Browser authentication calls stay on the web origin. The Next.js API proxy
// forwards them to the API and keeps httpOnly session cookies first-party.
const AUTH_API_BASE = "";

// A workspace load makes several protected requests at once. Share one refresh
// promise so they cannot rotate the same refresh token concurrently and trigger
// the backend's refresh-token reuse protection.
let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${AUTH_API_BASE}/api/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: "web" }),
      cache: "no-store",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

type ApiErrorBody = { message?: string | string[] | { message?: string; code?: string }; error?: string };

export async function authPost<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${AUTH_API_BASE}/api/${path.replace(/^\\//, "")}`, {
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
  return result;
}

export async function authGet<T>(path: string): Promise<T> {
  const url = `${AUTH_API_BASE}/api/${path.replace(/^\\//, "")}`;
  const send = () => fetch(url, {
    credentials: "include",
    cache: "no-store",
  });

  let response = await send();
  if (response.status === 401 && await refreshSession()) {
    // The browser has received the rotated httpOnly cookies before the shared
    // promise resolves, so all waiting requests retry with the same new session.
    response = await send();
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
