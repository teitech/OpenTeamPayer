import { NextResponse, type NextRequest } from "next/server";

// Ohne Sitzung erreichbar: Anmeldung (inkl. /login/code), Passwort-Links, E-Mail-Bestätigung, Cron (eigenes Geheimnis)
const PUBLIC_PATHS = ["/login", "/passwort-vergessen", "/passwort-neu", "/email-bestaetigen", "/api/cron"];
const SESSION_COOKIE = "tp_session";

function contentSecurityPolicy(nonce: string) {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    // Nur Skripte mit dem Nonce dieser Antwort (und was diese nachladen); eval nur im Entwicklungsmodus (React-Debugging)
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // style-Attribute (z. B. Diagramme, Konfetti) brauchen unsafe-inline; Styles können keinen Code ausführen
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/** Änderungen (POST usw.) nur von der eigenen Adresse; schützt zusätzlich zur Prüfung in den Server Actions. */
function crossOrigin(request: NextRequest): boolean {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return false;
  const origin = request.headers.get("origin");
  const app = process.env.APP_URL;
  if (!origin || !app) return false;
  try {
    return new URL(origin).origin !== new URL(app).origin;
  } catch {
    return true;
  }
}

/**
 * - Fremde Herkunft bei Änderungen → 403
 * - ohne Sitzungs-Cookie zur Anmeldung (ob die Sitzung gültig ist, prüft jede Seite selbst über requireUser)
 * - Content-Security-Policy mit Nonce für jede Seite
 */
export function proxy(request: NextRequest) {
  if (crossOrigin(request)) return new NextResponse("Anfrage von fremder Herkunft abgelehnt.", { status: 403 });

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));
  if (!isPublic && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
