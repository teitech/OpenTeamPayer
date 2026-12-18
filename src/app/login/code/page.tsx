import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { loginCode } from "@/app/actions/auth";
import { readChallenge } from "@/lib/mfa";

export default async function Page() {
  const ch = await readChallenge();
  return (
    <AuthShell title="Bestätigungscode">
      {ch ? (
        <>
          <p className="muted">Öffne deine Authenticator-App und gib den 6-stelligen Code für OpenTeamPayer ein.</p>
          <Form action={loginCode} submit="Anmelden">
            <Field label="Code" name="code" type="text" autoComplete="one-time-code" hint="Handy nicht zur Hand? Dann einen deiner Wiederherstellungscodes eingeben (xxxxx-xxxxx)." />
          </Form>
        </>
      ) : (
        <p role="alert" className="text-danger font-semibold">Die Anmeldung ist abgelaufen. Bitte noch einmal mit Passwort anmelden.</p>
      )}
      <Link href="/login" className="text-accent underline">Zurück zur Anmeldung</Link>
    </AuthShell>
  );
}
