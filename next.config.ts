import type { NextConfig } from "next";

// Sicherheits-Header für alle Antworten. Die CSP schränkt bewusst nur Einbettung, Formularziele und Plugins ein
// (kein script-src: Next.js braucht Inline-Skripte, eine strenge Skript-CSP bräuchte Nonces).
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
];

// Hostinger wrappt diese Konfiguration und setzt output: "standalone" selbst.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
