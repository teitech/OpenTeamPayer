// Spielt die SQL-Dateien aus db/migrations der Reihe nach ein und merkt sich die gelaufenen in schema_migrations.
// Aufruf: node --env-file=.env.local scripts/migrate.mjs   (braucht DATABASE_URL)
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL fehlt.");
  process.exit(1);
}
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db", "migrations");
const sql = postgres(url, { max: 1, onnotice: () => {} });

try {
  await sql`create table if not exists public.schema_migrations (version text primary key, applied_at timestamptz not null default now())`;
  // Nur ein Migrationslauf gleichzeitig (z. B. wenn zwei Container starten).
  await sql`select pg_advisory_lock(727274)`;
  const done = new Set((await sql`select version from public.schema_migrations`).map((r) => r.version));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  let count = 0;
  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    if (done.has(version)) continue;
    const body = await readFile(path.join(dir, file), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into public.schema_migrations (version) values (${version})`;
    });
    console.log("✓", file);
    count++;
  }
  console.log(count ? `${count} Migration(en) eingespielt.` : "Datenbank ist aktuell.");
} catch (e) {
  console.error("Migration fehlgeschlagen:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
