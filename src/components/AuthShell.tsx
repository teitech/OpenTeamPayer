import { AppFooter } from "./AppFooter";

export function AuthShell({ title, children, animatedLogo = false }: { title: string; children: React.ReactNode; animatedLogo?: boolean }) {
  return (
    <main className="min-h-screen grid place-items-center p-4">
      <div className="w-full max-w-md space-y-3">
        <div className="card space-y-5">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/openteampayer-logo-text.svg" alt="OpenTeamPayer" width={220} height={70} className="h-[70px] w-auto rounded-2xl bg-white px-3 py-2" />
            <h1 className="text-2xl font-bold mt-1">{title}</h1>
          </div>
          {children}
        </div>
        <AppFooter animatedLogo={animatedLogo} />
      </div>
    </main>
  );
}
