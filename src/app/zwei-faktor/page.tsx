import Link from "next/link";
import QRCode from "qrcode";
import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { CodesForm } from "@/components/CodesForm";
import { requireUser, needsTwoFactorSetup } from "@/lib/auth";
import { mfaStatus, pendingSetup } from "@/lib/mfa";
import { beginTwoFactor, confirmTwoFactor, disableTwoFactor, newRecoveryCodes } from "@/app/actions/security";
import { logout } from "@/app/actions/auth";

export default async function Page() {
  const me = await requireUser({ allowTwoFactorSetup: true });
  const st = await mfaStatus(me.id);
  const required = await needsTwoFactorSetup(me);
  const staff = me.role !== "mitglied";

  if (st.enabled) {
    return (
      <AuthShell title="Zwei-Faktor-Anmeldung">
        <p className="text-mint font-semibold">Eingeschaltet seit {new Date(st.enabledAt!).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}.</p>
        <p className="muted">Noch {st.codesLeft} von 10 Wiederherstellungscodes übrig.</p>
        <details className="space-y-3">
          <summary className="cursor-pointer font-semibold">Neue Wiederherstellungscodes erstellen</summary>
          <CodesForm action={newRecoveryCodes} submit="Neue Codes erstellen">
            <Field label="Aktueller Code aus der App" name="code" autoComplete="one-time-code" />
          </CodesForm>
        </details>
        <details className="space-y-3">
          <summary className="cursor-pointer font-semibold">{staff ? "Neues Handy einrichten" : "Zwei-Faktor-Anmeldung ausschalten"}</summary>
          {staff && <p className="muted text-sm">Für Admin und Kassenwart ist sie Pflicht: Nach dem Ausschalten richtest du sie direkt neu ein.</p>}
          <Form action={disableTwoFactor} submit={staff ? "Zurücksetzen und neu einrichten" : "Ausschalten"} buttonClass="btn btn-ghost">
            <Field label="Passwort" name="password" type="password" autoComplete="current-password" />
            <Field label="Code aus der App oder Wiederherstellungscode" name="code" autoComplete="one-time-code" />
          </Form>
        </details>
        <Link href="/konto" className="text-accent underline">Zurück zu „Mein Konto“</Link>
      </AuthShell>
    );
  }

  const pending = await pendingSetup(me.id, me.email);
  return (
    <AuthShell title="Zwei-Faktor-Anmeldung einrichten">
      {required && (
        <p role="alert" className="font-semibold">
          Für Admin und Kassenwart ist die Zwei-Faktor-Anmeldung Pflicht. Bitte richte sie jetzt ein, danach geht es weiter.
        </p>
      )}
      <p className="muted">
        Beim Anmelden brauchst du dann zusätzlich zum Passwort einen Code aus einer App auf deinem Handy, z. B.
        Google Authenticator, Microsoft Authenticator, Aegis oder 1Password. So kommt niemand mit einem erratenen Passwort in dein Konto.
      </p>
      {!pending ? (
        <form action={beginTwoFactor}>
          <button className="btn">Einrichtung starten</button>
        </form>
      ) : (
        <>
          <ol className="list-decimal pl-5 space-y-2">
            <li>Öffne die App und füge ein neues Konto hinzu („QR-Code scannen“).</li>
            <li>Scanne diesen Code:</li>
          </ol>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={await QRCode.toDataURL(pending.uri, { margin: 2, width: 220 })} alt="QR-Code für die Authenticator-App" width={220} height={220} className="mx-auto rounded bg-white p-2" />
          <details>
            <summary className="cursor-pointer muted text-sm">Scannen klappt nicht? Schlüssel zum Abtippen</summary>
            <p className="font-mono break-all mt-2">{pending.secret.replace(/(.{4})/g, "$1 ").trim()}</p>
          </details>
          <CodesForm action={confirmTwoFactor} submit="Einschalten">
            <Field label="3. Den 6-stelligen Code aus der App eingeben" name="code" autoComplete="one-time-code" />
          </CodesForm>
        </>
      )}
      {required ? (
        <form action={logout}>
          <button className="btn btn-ghost">Abmelden</button>
        </form>
      ) : (
        <Link href="/konto" className="text-accent underline">Zurück zu „Mein Konto“</Link>
      )}
    </AuthShell>
  );
}
