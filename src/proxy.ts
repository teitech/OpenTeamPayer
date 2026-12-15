import { NextResponse, type NextRequest } from "next/server";

// Ohne Sitzung erreichbar: Anmeldung, Passwort-Links, E-Mail-Bestätigung, Cron (eigenes Geheimnis)
const PUBLIC_PATHS = ["/login", "/passwort-vergessen", "/passwort-neu", "/email-bestaetigen", "/api/cron"];
const SESSION_COOKIE = "tp_session";

/**
 * Schnelle Vorprüfung: ohne Sitzungs-Cookie geht es zur Anmeldung.
 * Ob die Sitzung gültig ist, prüft jede Seite selbst (requireUser in src/lib/auth.ts gegen die Datenbank).
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));
  if (!isPublic && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
