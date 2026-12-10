import { GroupName } from "@/components/group-name";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { DAYS } from "@/lib/profile";
import { groupShade, parseSchedule } from "@/lib/events";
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
          <div className="flex w-fit items-center gap-3 rounded-full bg-white py-1.5 pl-2 pr-4 shadow-sm">
            <span className={`h-6 w-6 rounded-full ${c.solid}`} />
            <h2 className="text-lg font-bold text-slate-800">{b.name}</h2>
            <span className="text-sm text-slate-500">{b.groups.length} grup · {b.groups.reduce((n, g) => n + g._count.members, 0)} sporcu</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {b.groups.map((g) => {
              const sched = parseSchedule(g.schedule);
              const isOpen = open === g.id;
              return (
                <div key={g.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
                  <div className={`flex items-center justify-between gap-2 px-4 py-3 text-white ${groupShade(g.name)}`}>
                    <b className="text-lg tracking-wide"><GroupName name={g.name} /></b>
                    <div className="flex items-center gap-2">
                      {saved === g.id && <span className="rounded-full bg-emerald-400 px-3 py-0.5 text-sm font-semibold text-emerald-950">Kaydedildi</span>}
                      <span className="rounded-full bg-white/20 px-3 py-0.5 text-sm font-medium">{g._count.members} sporcu</span>
                    </div>
                  </div>
                  <div className="space-y-3 p-4">
                  <div className="grid grid-cols-7 gap-1">
                    {DAYS.map((d) => {
                      const slots = sched.filter((x) => x.day === d.n);
                      const on = slots.length > 0;
                      return (
                        <div key={d.n} className={`flex min-h-16 flex-col items-center justify-start rounded-xl px-0.5 py-1.5 text-center ${on ? `${groupShade(g.name)} text-white` : "bg-slate-50 text-slate-300"}`}>
                          <span className="text-xs font-bold uppercase">{d.short}</span>
                          {slots.map((x, i) => (
                            <span key={i} className="mt-1 text-[11px] leading-tight font-medium">{x.start}{x.end && <><br />{x.end}</>}</span>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                  {sched.length === 0 && <p className="text-sm text-slate-500">Program girilmemiş.</p>}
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
                    <a href={`/panel/gruplar?grup=${g.id}`} className="block h-11 rounded-xl bg-slate-100 text-center font-semibold leading-[2.75rem] text-slate-700 hover:bg-slate-200">✏️ Programı Düzenle</a>
                  )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ); })}
    </div>
  );
}
