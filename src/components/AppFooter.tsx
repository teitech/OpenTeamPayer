import Link from "next/link";
import pkg from "../../package.json";
import { CoinCupLogo } from "./CoinCupLogo";

/** Zeigt die aktive Version (aus package.json, passend zum Git-Tag vX.Y.Z) und den Entwickler. */
export function AppFooter({ animatedLogo = false, guide = false }: { animatedLogo?: boolean; guide?: boolean }) {
  return (
    <footer className="muted text-sm text-center py-3 space-y-1">
      {animatedLogo ? (
        <CoinCupLogo size={96} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/teampayer-logo.svg" alt="" width={96} height={96} className="mx-auto" />
      )}
      <p>
        <span className="text-mint font-semibold">TeamPayer</span> • Version {pkg.version}
      </p>
      <p>
        Open Source unter MIT-Lizenz •{" "}
        <a href="https://github.com/teitech/OpenTeamPayer" target="_blank" rel="noopener noreferrer" className="text-accent underline">
          GitHub
        </a>
      </p>
      {guide && (
        <p className="pt-2">
          <Link href="/anleitung" className="btn btn-ghost">📖 Anleitung</Link>
        </p>
      )}
    </footer>
  );
}
