/** OpenTeamPayer-Logo als SVG: Münzen fallen nacheinander in die Kaffeetasse (Animation siehe globals.css, .coin-fall). Zeichnung wie public/openteampayer-logo.svg. */
export function CoinCupLogo({ size = 96 }: { size?: number }) {
  const coin = (cls: string, delay?: string) => (
    <g className={cls} style={delay ? { animationDelay: delay } : undefined}>
      <circle cx="118" cy="145" r="31" fill="url(#tp-coin)" stroke="#15436A" strokeWidth="5" />
      <text x="118" y="158" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="34" fontWeight="700" fill="#15436A">€</text>
    </g>
  );
  return (
    <svg viewBox="0 0 236 236" width={size} height={size} role="img" aria-label="OpenTeamPayer: Münzen fallen in eine Kaffeetasse" className="mx-auto block">
      <defs>
        <linearGradient id="tp-coin" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#54D9B6" />
          <stop offset="1" stopColor="#22B99E" />
        </linearGradient>
      </defs>
      <rect width="236" height="236" rx="58" fill="#15436A" />
      {/* Drei Teammitglieder */}
      <circle cx="72" cy="75" r="18" fill="#69E2C2" />
      <circle cx="164" cy="75" r="18" fill="#69E2C2" />
      <circle cx="118" cy="59" r="19" fill="#FFFFFF" />
      <path d="M43 120c0-22 13-34 29-34s29 12 29 34" fill="none" stroke="#69E2C2" strokeWidth="15" strokeLinecap="round" />
      <path d="M133 120c0-22 13-34 29-34s29 12 29 34" fill="none" stroke="#69E2C2" strokeWidth="15" strokeLinecap="round" />
      <path d="M79 111c0-24 17-39 39-39s39 15 39 39" fill="none" stroke="#FFFFFF" strokeWidth="16" strokeLinecap="round" />
      {/* Münze, die oben aus der Tasse schaut */}
      {coin("")}
      {/* fallende Münzen: erscheinen oben, sinken hinter die Tassenwand */}
      {coin("coin-fall", "0s")}
      {coin("coin-fall", "1.2s")}
      {coin("coin-fall", "2.4s")}
      {/* Tasse (vorn, verdeckt die Münzen) */}
      <path d="M65 165h106l-8 43c-2 12-10 18-22 18H95c-12 0-20-6-22-18l-8-43Z" fill="#FFFFFF" />
      <path d="M163 173h9c15 0 23 8 23 20s-8 20-23 20h-13" fill="none" stroke="#69E2C2" strokeWidth="10" strokeLinecap="round" />
      <path d="M59 162h118" stroke="#69E2C2" strokeWidth="9" strokeLinecap="round" />
      <path d="M89 187h46" stroke="#15436A" strokeWidth="5" strokeLinecap="round" />
      <path d="M104 199h17" stroke="#27BFA5" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
