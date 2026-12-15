import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { setNewPassword } from "@/app/actions/auth";
import { peekMailToken } from "@/lib/session";

export default async function Page({ searchParams }: PageProps<"/passwort-neu">) {
  const { token } = await searchParams;
  const t = typeof token === "string" ? token : "";
  const valid = t ? await peekMailToken(t, "reset") : null;
  if (!valid) {
    return (
      <AuthShell title="Link ungültig">
        <p role="alert" className="text-danger font-semibold">Der Link ist abgelaufen oder wurde schon benutzt.</p>
        <Link href="/passwort-vergessen" className="text-accent underline">Neuen Link anfordern</Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Neues Passwort festlegen">
      <Form action={setNewPassword} submit="Passwort speichern">
        <input type="hidden" name="token" value={t} />
        <Field label="Neues Passwort" name="password" type="password" autoComplete="new-password" hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffern." />
        <Field label="Wiederholen" name="password2" type="password" autoComplete="new-password" />
      </Form>
    </AuthShell>
  );
}
