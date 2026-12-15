import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { setNewPassword } from "@/app/actions/auth";

export default function Page() {
  return (
    <AuthShell title="Neues Passwort festlegen">
      <Form action={setNewPassword} submit="Passwort speichern">
        <Field label="Neues Passwort" name="password" type="password" autoComplete="new-password" hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffern." />
        <Field label="Wiederholen" name="password2" type="password" autoComplete="new-password" />
      </Form>
    </AuthShell>
  );
}
