"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { fireConfetti } from "@/lib/confetti";

type State = { error?: string; ok?: string } | undefined;

export function Form({
  action,
  children,
  submit,
  className = "space-y-4",
  celebrate = false,
  keepValues = false,
  clearOnOk = false,
  buttonClass = "btn",
}: {
  action: (s: State, f: FormData) => Promise<State>;
  children: React.ReactNode;
  submit: string;
  className?: string;
  /** Konfetti, sobald die Aktion erfolgreich war (z. B. bestätigte Zahlung). */
  celebrate?: boolean;
  /**
   * Felder nach dem Speichern nicht zurücksetzen. Nötig für Bearbeiten-Formulare: React 19 setzt sonst
   * nach jedem Absenden alle Felder auf den Ausgangszustand zurück (Auswahllisten springen auf den ersten Eintrag),
   * obwohl gespeichert wurde. Buchungsformulare wollen das Leeren und lassen es aus.
   */
  keepValues?: boolean;
  /** Mit keepValues: Felder erst nach Erfolg leeren (bei Fehlern bleibt der getippte Text erhalten). */
  clearOnOk?: boolean;
  /** Aussehen des Absende-Knopfs (Standard: auffällig). */
  buttonClass?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [, startTransition] = useTransition();
  // Bei keepValues läuft das Absenden über JavaScript. Bis die Seite bereit ist, bleibt der Knopf gesperrt:
  // sonst würde der Browser das Formular auf die alte Weise abschicken und die Felder in die Adresszeile schreiben.
  const [ready, setReady] = useState(!keepValues);
  useEffect(() => setReady(true), []);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clearOnOk && state?.ok) formRef.current?.reset();
  }, [state, clearOnOk]);
  useEffect(() => {
    if (!celebrate || !state?.ok) return;
    const r = formRef.current?.getBoundingClientRect();
    fireConfetti(r ? { x: r.left + r.width / 2, y: r.bottom } : undefined);
  }, [state, celebrate]);
  return (
    <form
      ref={formRef}
      className={className}
      {...(keepValues
        ? {
            onSubmit: (e: React.FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              startTransition(() => formAction(data));
            },
          }
        : { action: formAction })}
    >
      {children}
      {state?.error && (
        <p role="alert" className="text-danger font-semibold">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-mint font-semibold">
          {state.ok}
        </p>
      )}
      <button className={buttonClass} disabled={pending || !ready}>
        {pending ? "Bitte warten …" : submit}
      </button>
    </form>
  );
}

export function Field({
  label,
  name,
  type = "text",
  required = true,
  defaultValue,
  autoComplete,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number;
  autoComplete?: string;
  hint?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        className="input"
        step={type === "number" ? "0.01" : undefined}
      />
      {hint && <p className="muted text-sm mt-1">{hint}</p>}
    </div>
  );
}
