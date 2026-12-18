import { requireUser } from "@/lib/auth";
import { GUIDE_UPDATED, visibleGuide } from "@/lib/guide";
import { getSettings } from "@/lib/data";
import { GuideView } from "@/components/GuideView";
import { fmtDate } from "@/lib/format";

export default async function Anleitung() {
  const me = await requireUser();
  const staff = me.role !== "mitglied";
  const sections = visibleGuide(staff, (await getSettings()).features);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Anleitung</h1>
        <p className="muted text-sm">
          So funktioniert OpenTeamPayer. Stand: {fmtDate(GUIDE_UPDATED)}.
          {staff ? " Du siehst auch die Abschnitte für Admin und Kassenwart." : ""}
        </p>
      </div>
      <GuideView sections={sections} />
    </div>
  );
}
