import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseSchedule } from "@/lib/events";
import { DAYS, todayTR } from "@/lib/profile";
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
  const today = todayTR();
  const todayN = ((today.getUTCDay() + 6) % 7) + 1; // 1 = Pazartesi
  const dayNum = (n: number) => new Date(today.getTime() + (n - todayN) * 86_400_000).getUTCDate();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Ders Programı</h1>
      {children.map((c) => {
        const sched = parseSchedule(c.group?.schedule ?? []);
        const col = cityColor(c.branch.name);
        return (
          <section key={c.id} className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="flex items-center gap-3 px-4 pt-4">
              <MemberAvatar member={c} size={40} branch={c.branch.name} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.firstName} {c.lastName}</p>
                <p className={`truncate text-xs font-medium ${col.text}`}>{c.group?.name ?? "Grup yok"} · {c.branch.name}</p>
              </div>
            </div>
            {/* Haftalık şerit: antrenman günleri dolu daire */}
            <div className="grid grid-cols-7 gap-1 px-4 py-3">
              {DAYS.map((d) => {
                const on = sched.some((x) => x.day === d.n);
                const isToday = d.n === todayN;
                return (
                  <div key={d.n} className="flex flex-col items-center gap-1">
                    <span className={`text-[10px] font-semibold uppercase ${isToday ? "text-slate-900" : "text-slate-400"}`}>{d.short}</span>
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${on ? `${col.solid} text-white` : "text-slate-400"} ${isToday ? "ring-2 ring-slate-900 ring-offset-1" : ""}`}>
                      {dayNum(d.n)}
                    </span>
                  </div>
                );
              })}
            </div>
            {sched.length === 0 ? (
              <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-500">Grubun programı henüz girilmedi.</p>
            ) : (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {DAYS.filter((d) => sched.some((x) => x.day === d.n)).map((d) => {
                  const list = sched.filter((x) => x.day === d.n);
                  const rel = d.n === todayN ? "Bugün" : d.n === (todayN % 7) + 1 ? "Yarın" : "";
                  return (
                    <li key={d.n} className="flex items-center gap-3 px-4 py-2.5">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white ${col.solid}`}>{d.short}</span>
                      <span className="flex-1 text-[15px]">
                        {d.long}
                        {rel && <span className="ml-2 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">{rel}</span>}
                      </span>
                      <span className="text-[15px] font-semibold tabular-nums text-slate-700">
                        {list.map((x) => `${x.start}${x.end ? `–${x.end}` : ""}`).join(", ")}
                      </span>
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
