import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Field, Form } from "@/components/Form";
import { login } from "@/app/actions/auth";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { fehler } = await searchParams;
  return (
    <AuthShell title="Anmelden" animatedLogo>
      {fehler === "link" && (
        <p role="alert" className="text-danger font-semibold">
          Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an und öffne ihn im selben Browser, in dem du ihn angefordert hast.
        </p>
      )}
      <Form action={login} submit="Anmelden">
        <Field label="E-Mail" name="email" type="email" autoComplete="username" />
        <Field label="Passwort" name="password" type="password" autoComplete="current-password" />
      </Form>
      <Link href="/passwort-vergessen" className="text-accent underline">
        Passwort vergessen?
      </Link>
    </AuthShell>
  );
}
