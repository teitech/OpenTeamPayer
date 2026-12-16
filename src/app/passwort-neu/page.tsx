import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Form } from "@/components/Form";
import { setNewPassword } from "@/app/actions/auth";
import { peekMailToken } from "@/lib/session";
import { sql } from "@/lib/db";
import { NewPasswordFields } from "@/components/NewPasswordFields";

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
  const [p] = await sql()`select first_name, last_name, email from public.profiles where id = ${valid.userId}`;
  return (
    <AuthShell title="Neues Passwort festlegen">
      <Form action={setNewPassword} submit="Passwort speichern">
        <input type="hidden" name="token" value={t} />
        <NewPasswordFields info={{ firstName: p?.first_name, lastName: p?.last_name, email: p?.email }} />
      </Form>
    </AuthShell>
  );
}
