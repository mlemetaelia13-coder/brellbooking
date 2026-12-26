export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

type ApiErrorBody = { message?: string | string[] | { message?: string; code?: string }; error?: string };

export async function authPost<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${API_BASE}/api/${path.replace(/^\//, "")}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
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
  const url = `${API_BASE}/api/${path.replace(/^\//, "")}`;
  const send = () => fetch(url, {
    credentials: "include",
    cache: "no-store",
  });
  let response = await send();
  if (response.status === 401) {
    const refreshed = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: "web" }),
    }).catch(() => null);
    if (refreshed?.ok) response = await send();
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
