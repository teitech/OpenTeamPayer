import { requireStaff } from "@/lib/auth";
import { greeting } from "@/lib/mail";
import { broadcastRecipients } from "@/app/actions/broadcast";
import { BroadcastForm } from "@/components/BroadcastForm";

export default async function Rundmail() {
  const me = await requireStaff();
  const recipients = await broadcastRecipients(me);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Rundmail</h1>
      <section className="card space-y-3">
        <p>
          Schreibe einmal eine Mail, die an alle aktiven Mitglieder geht, zum Beispiel bei einer neuen Adresse der App. Jedes Mitglied bekommt sie einzeln mit
          persönlicher Anrede, niemand sieht die Adressen der anderen. Antworten gehen an dich.
        </p>
        <p className="muted text-sm">
          {me.role === "admin" ? "Empfänger: alle aktiven Mitglieder." : "Empfänger: alle aktiven Teammitglieder und du selbst."} Jede Rundmail wird im Protokoll
          vermerkt. Die Mail wird als reiner Text verschickt.
        </p>
        <BroadcastForm count={recipients.length} sender={`${me.first_name} ${me.last_name}`} sampleGreeting={greeting(me.gender, me.first_name)} />
      </section>
    </div>
  );
}
