"use client";

import { useEffect, useRef, useState } from "react";
import { fireConfetti } from "@/lib/confetti";
import { fmtEuro } from "@/lib/format";
import { markCelebrated } from "@/app/actions/celebrate";

/** Meldung mit Konfetti, wenn seit dem letzten Besuch eine Zahlung des Mitglieds bestätigt wurde. */
export function PaymentCelebration({ total, count, upTo }: { total: number; count: number; upTo: string }) {
  const [open, setOpen] = useState(true);
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    fireConfetti();
    markCelebrated(upTo).catch(() => {});
  }, [upTo]);

  if (!open) return null;
  return (
    <div role="status" className="card flex flex-wrap items-center justify-between gap-3 border-mint">
      <p className="font-semibold">
        <span aria-hidden>🎉 </span>
        {count === 1
          ? `Deine Zahlung über ${fmtEuro(total)} wurde bestätigt. Danke!`
          : `Deine ${count} Zahlungen über zusammen ${fmtEuro(total)} wurden bestätigt. Danke!`}
      </p>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
        Schließen
      </button>
    </div>
  );
}
