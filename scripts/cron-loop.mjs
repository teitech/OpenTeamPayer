// Ruft einmal am Tag den täglichen Lauf der App auf (läuft als eigener Container).
// Nach einem Neustart wird der heutige Lauf nachgeholt; doppelte Aufrufe schaden nicht.
const { APP_INTERNAL_URL = "http://app:3000", CRON_SECRET, CRON_HOUR = "7" } = process.env;
if (!CRON_SECRET) {
  console.error("CRON_SECRET fehlt.");
  process.exit(1);
}
const hour = Number(CRON_HOUR);
const berlin = () => {
  const [day, time] = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).split(" ");
  return { day, hour: Number(time.slice(0, 2)) };
};

let done = "";
async function tick() {
  const now = berlin();
  if (done === now.day || now.hour < hour) return;
  try {
    const res = await fetch(`${APP_INTERNAL_URL}/api/cron/daily`, { headers: { authorization: `Bearer ${CRON_SECRET}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const r = await res.json();
    // Nur Zahlen ins Protokoll: Fehlertexte können Mailadressen enthalten.
    const { errors = [], ...counts } = r;
    console.log(now.day, "Tageslauf:", JSON.stringify(counts), errors.length ? `${errors.length} Fehler` : "");
    done = now.day;
  } catch (e) {
    console.error(now.day, "Tageslauf fehlgeschlagen, neuer Versuch in 5 Minuten:", e.message);
  }
}
await tick();
setInterval(tick, 5 * 60_000);
process.on("SIGTERM", () => process.exit(0));
