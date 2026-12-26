export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "content-length",
  "content-encoding",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
]);

async function proxyApiRequest(request: Request, context: RouteContext): Promise<Response> {
  const apiBase = process.env.NEXT_PUBLIC_API_URL || process.env.API_PROXY_TARGET;
  if (!apiBase) {
    return Response.json(
      { message: "The API proxy is not configured." },
      { status: 503 },
    );
  }

  try {
    const { path } = await context.params;
    const requestUrl = new URL(request.url);
    const apiUrl = new URL(
      `/api/${path.map((segment) => encodeURIComponent(segment)).join("/")}${requestUrl.search}`,
      apiBase,
    );

    const requestHeaders = new Headers(request.headers);
    for (const header of HOP_BY_HOP_HEADERS) requestHeaders.delete(header);
    requestHeaders.delete("accept-encoding");

    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const upstreamRequest: RequestInit = {
      method: request.method,
      headers: requestHeaders,
      cache: "no-store",
      redirect: "manual",
    };
    if (hasBody) upstreamRequest.body = await request.arrayBuffer();

    const upstream = await fetch(apiUrl, upstreamRequest);

    const responseHeaders = new Headers();
    upstream.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "set-cookie" && !HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
        responseHeaders.append(key, value);
      }
    });

    // Preserve each cookie separately so the browser stores the access and refresh
    // cookies on the web application's own origin rather than the API subdomain.
    const cookies = upstream.headers.getSetCookie?.() ?? [];
    for (const cookie of cookies) responseHeaders.append("set-cookie", cookie);

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { message: "The authentication service is temporarily unavailable." },
      { status: 502 },
    );
  }
}

export const GET = proxyApiRequest;
export const HEAD = proxyApiRequest;
export const POST = proxyApiRequest;
export const PUT = proxyApiRequest;
export const PATCH = proxyApiRequest;
export const DELETE = proxyApiRequest;
export const OPTIONS = proxyApiRequest;
