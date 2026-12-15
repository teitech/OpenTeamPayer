import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Form } from "@/components/Form";
import { confirmEmail } from "@/app/actions/auth";
import { peekMailToken } from "@/lib/session";

export default async function Page({ searchParams }: PageProps<"/email-bestaetigen">) {
  const { token } = await searchParams;
  const t = typeof token === "string" ? token : "";
  const valid = t ? await peekMailToken(t, "email") : null;
  return (
    <AuthShell title="Neue E-Mail-Adresse bestätigen">
      {valid ? (
        <>
          <p>Neue Adresse: <strong>{valid.newEmail}</strong></p>
          <Form action={confirmEmail} submit="Jetzt bestätigen">
            <input type="hidden" name="token" value={t} />
          </Form>
        </>
      ) : (
        <p role="alert" className="text-danger font-semibold">Der Link ist abgelaufen oder wurde schon benutzt.</p>
      )}
      <Link href="/" className="text-accent underline">Zur Anmeldung</Link>
    </AuthShell>
  );
}
