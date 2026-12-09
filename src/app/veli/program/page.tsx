import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseSchedule } from "@/lib/events";
import { DAYS } from "@/lib/profile";
import { cityColor } from "@/lib/branch-color";
import { MemberAvatar } from "@/components/member-avatar";

export const metadata: Metadata = { title: "Ders Programı" };

export default async function ProgramPage() {
  const user = await requireUser(["PARENT"]);
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: { branch: true, group: true },
    orderBy: { firstName: "asc" },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Ders Programı</h1>
      {children.map((c) => {
        const sched = parseSchedule(c.group?.schedule ?? []);
        const col = cityColor(c.branch.name);
        return (
          <section key={c.id} className="card space-y-3">
            <div className="flex items-center gap-3">
              <MemberAvatar member={c} size={48} branch={c.branch.name} />
              <div>
                <p className="font-bold">{c.firstName} {c.lastName}</p>
                <p className={`text-sm font-medium ${col.text}`}>{c.group?.name ?? "Grup yok"} · {c.branch.name}</p>
              </div>
            </div>
            {sched.length === 0 ? (
              <p className="text-sm text-slate-500">Grubun programı henüz girilmedi.</p>
            ) : (
              <ul className="space-y-2">
                {DAYS.map((d) => {
                  const today = sched.filter((x) => x.day === d.n);
                  return (
                    <li key={d.n} className={`flex items-center gap-3 rounded-xl p-3 ${today.length ? col.soft : "bg-slate-50 text-slate-400"}`}>
                      <b className="w-24">{d.long}</b>
                      <span className="flex-1 text-right font-semibold">{today.length ? today.map((x) => `${x.start}${x.end ? `–${x.end}` : ""}`).join(", ") : "—"}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
