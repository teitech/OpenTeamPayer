import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { changePassword } from "@/app/actions/auth";
import { requireUser } from "@/lib/auth";

export default async function Page() {
  await requireUser({ allowPasswordChange: true });
  return (
    <AuthShell title="Eigenes Passwort festlegen">
      <p className="muted">Bitte ersetze das vorläufige Passwort durch ein eigenes, sicheres Passwort.</p>
      <Form action={changePassword} submit="Passwort speichern">
        <Field label="Vorläufiges Passwort" name="current" type="password" autoComplete="current-password" required={false} />
        <Field label="Neues Passwort" name="password" type="password" autoComplete="new-password" hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffern." />
        <Field label="Wiederholen" name="password2" type="password" autoComplete="new-password" />
      </Form>
    </AuthShell>
  );
}
