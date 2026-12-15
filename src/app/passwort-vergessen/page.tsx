import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { forgotPassword } from "@/app/actions/auth";

export default function Page() {
  return (
    <AuthShell title="Passwort vergessen">
      <Form action={forgotPassword} submit="Link anfordern">
        <Field label="E-Mail" name="email" type="email" autoComplete="username" />
      </Form>
      <Link href="/login" className="text-accent underline">
        Zurück zur Anmeldung
      </Link>
    </AuthShell>
  );
}
