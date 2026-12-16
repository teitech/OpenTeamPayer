import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { changePassword } from "@/app/actions/auth";
import { requireUser } from "@/lib/auth";
import { NewPasswordFields } from "@/components/NewPasswordFields";

export default async function Page() {
  const me = await requireUser({ allowPasswordChange: true });
  return (
    <AuthShell title="Eigenes Passwort festlegen">
      {me.must_change_password ? (
        <p className="muted">Bitte ersetze das vorläufige Passwort durch ein eigenes, sicheres Passwort.</p>
      ) : (
        <p className="muted">Danach bist du auf allen anderen Geräten abgemeldet.</p>
      )}
      <Form action={changePassword} submit="Passwort speichern">
        <Field label="Bisheriges bzw. vorläufiges Passwort" name="current" type="password" autoComplete="current-password" />
        <NewPasswordFields info={{ firstName: me.first_name, lastName: me.last_name, email: me.email }} />
      </Form>
    </AuthShell>
  );
}
