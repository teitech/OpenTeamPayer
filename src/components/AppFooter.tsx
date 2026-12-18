import Link from "next/link";
import pkg from "../../package.json";
import { CoinCupLogo } from "./CoinCupLogo";
import { getSettings } from "@/lib/data";
import { linkify } from "@/lib/settings";

/** Fest sind nur Name, Version und Anleitung; der restliche Text kommt aus den Einstellungen. */
export async function AppFooter({ animatedLogo = false, guide = false }: { animatedLogo?: boolean; guide?: boolean }) {
  const { footerText } = await getSettings();
  return (
    <footer className="muted text-sm text-center py-3 space-y-1">
      {animatedLogo ? (
        <CoinCupLogo size={96} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/openteampayer-logo.svg" alt="" width={96} height={96} className="mx-auto" />
      )}
      <p>
        <span className="text-mint font-semibold">OpenTeamPayer</span> • Version {pkg.version}
      </p>
      {footerText.split("\n").map((line, i) => (
        <p key={i} className="break-words">
          {linkify(line).map((p, j) =>
            p.href ? (
              <a key={j} href={p.href} target="_blank" rel="noopener noreferrer" className="text-accent underline">{p.text}</a>
            ) : (
              p.text
            ),
          )}
        </p>
      ))}
      {guide && (
        <p className="pt-2">
          <Link href="/anleitung" className="btn btn-ghost">📖 Anleitung</Link>
        </p>
      )}
    </footer>
  );
}
