import type { Metadata } from "next";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { DAYS } from "@/lib/profile";
import { parseSchedule } from "@/lib/events";
import { saveGroupSchedule } from "../actions";
import { cityColor } from "@/lib/branch-color";

export const metadata: Metadata = { title: "Ders Programı" };

export default async function GroupSchedulePage({ searchParams }: PageProps<"/panel/gruplar">) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const canEdit = !scope;
  const sp = await searchParams;
  const open = typeof sp.grup === "string" ? sp.grup : "";
  const saved = typeof sp.kaydedildi === "string" ? sp.kaydedildi : "";
  const branches = await db.branch.findMany({
    where: { clubId: user.clubId, ...(scope?.branchId ? { id: scope.branchId } : {}) },
    include: { groups: { include: { _count: { select: { members: { where: { status: "ACTIVE" } } } } }, orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Grup Ders Programı</h1>
        <p className="text-slate-500">{canEdit ? "Her grubun haftalık antrenman günlerini ve saatlerini girin. Veliler sporcunun grubunun programını takvimde görür." : "Şubenizdeki grupların haftalık antrenman programı."}</p>
      </div>
      {branches.map((b) => { const c = cityColor(b.name); return (
        <section key={b.id} className="space-y-3">
          <h2 className={`inline-block rounded-full px-4 py-1.5 text-lg font-semibold text-white ${c.solid}`}>{b.name}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {b.groups.map((g) => {
              const sched = parseSchedule(g.schedule);
              const isOpen = open === g.id;
              return (
                <div key={g.id} className={`space-y-3 rounded-2xl p-4 shadow-sm ${c.tile}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <b className="text-lg">{g.name}</b>
                      <p className="text-sm opacity-70">{g._count.members} sporcu</p>
                    </div>
                    {saved === g.id && <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">Kaydedildi</span>}
                  </div>
                  {sched.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {sched.map((s) => (
                        <span key={s.day} className="rounded-lg bg-white/80 px-2.5 py-1 text-sm font-medium ring-1 ring-black/5">
                          {DAYS[s.day - 1].short} {s.start}{s.end && `–${s.end}`}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">Program girilmemiş.</p>
                  )}
                  {!canEdit ? null : isOpen ? (
                    <form action={saveGroupSchedule.bind(null, g.id)} className="space-y-2">
                      {DAYS.map((d) => {
                        const cur = sched.find((s) => s.day === d.n);
                        return (
                          <div key={d.n} className="flex items-center gap-2">
                            <label className="flex h-11 w-28 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 font-semibold text-slate-600 has-checked:border-sky-600 has-checked:bg-sky-600 has-checked:text-white">
                              <input type="checkbox" name={`on_${d.n}`} defaultChecked={!!cur} className="sr-only" />{d.long}
                            </label>
                            <input type="time" name={`start_${d.n}`} defaultValue={cur?.start || "18:00"} className="input h-11 flex-1" aria-label={`${d.long} başlangıç`} />
                            <span className="text-slate-400">–</span>
                            <input type="time" name={`end_${d.n}`} defaultValue={cur?.end || "19:30"} className="input h-11 flex-1" aria-label={`${d.long} bitiş`} />
                          </div>
                        );
                      })}
                      <button className="btn-primary h-12 w-full rounded-xl text-base">Programı Kaydet</button>
                    </form>
                  ) : (
                    <a href={`/panel/gruplar?grup=${g.id}`} className="block h-11 rounded-xl bg-white text-center font-semibold leading-[2.75rem] ring-1 ring-black/10">Programı Düzenle</a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ); })}
    </div>
  );
}
