import { GroupName } from "@/components/group-name";
import type { Metadata } from "next";
import { cityColor } from "@/lib/branch-color";
import { AttendanceSaveButton } from "./save-button";
import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { DAYS, isoDay, parseDateInput, todayTR } from "@/lib/profile";
import { saveAttendance, setAttendance } from "../actions";

export const metadata: Metadata = { title: "Yoklama" };

export default async function AttendancePage({ searchParams }: PageProps<"/panel/yoklama">) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const branchOnly = scope?.branchId ? { branchId: scope.branchId } : {};
  const sp = await searchParams;
  const groupId = typeof sp.grup === "string" ? sp.grup : "";
  const date = parseDateInput(typeof sp.tarih === "string" ? sp.tarih : null) ?? todayTR();
  const ymd = date.toISOString().slice(0, 10);
  const dayName = DAYS[isoDay(date) - 1].long;

  if (!groupId) {
    const branches = await db.branch.findMany({
      where: { clubId: user.clubId, ...(scope?.branchId ? { id: scope.branchId } : {}) },
      include: { groups: { include: { _count: { select: { members: { where: { status: "ACTIVE" } } } } }, orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    });
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Yoklama</h1>
          <p className="text-slate-500">Grubu seçin. Bugün: {dayName}</p>
        </div>
        {branches.map((b) => (
          <section key={b.id} className="space-y-3">
            <h2 className={`inline-block rounded-full px-4 py-1.5 text-lg font-semibold text-white ${cityColor(b.name).solid}`}>{b.name}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {b.groups.map((g) => (
                <Link key={g.id} href={`/panel/yoklama?grup=${g.id}`} className={`flex min-h-24 flex-col justify-between rounded-2xl ${cityColor(b.name).tile} p-4 shadow-sm active:scale-[0.98]`}>
                  <b className="text-lg leading-tight"><GroupName name={g.name} /></b>
                  <span className="text-sm opacity-70">{g._count.members} sporcu</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  const group = await db.trainingGroup.findFirst({ where: { id: groupId, clubId: user.clubId, ...branchOnly }, include: { branch: true } });
  if (!group) return <p className="card">Grup bulunamadı. <Link href="/panel/yoklama" className="text-brand-700">Geri dön</Link></p>;
  const members = await db.member.findMany({
    where: { groupId: group.id, status: "ACTIVE" },
    include: { attendance: { where: { date } } },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
  const taken = members.some((m) => m.attendance.length > 0);
  const back = `/panel/yoklama?grup=${group.id}&tarih=${ymd}`;
  const saved = typeof sp.kaydedildi === "string" ? sp.kaydedildi : null;
  const came = members.filter((m) => m.attendance[0]?.present);
  const missed = members.filter((m) => m.attendance[0] && !m.attendance[0].present);
  // Seçim ekranında yalnızca henüz "geldi" işaretlenmemiş sporcular kalır; seçimler her kayıttan sonra temizlenir.
  const pickable = members.filter((m) => !m.attendance[0]?.present);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/panel/yoklama" className="text-sm text-brand-700">‹ Gruplar</Link>
          <h1 className="text-2xl font-bold">{group.name} yoklaması</h1>
          <p className="text-slate-500">{group.branch.name} · {dayName}{taken && " · yoklama alındı"}</p>
        </div>
        <form className="flex gap-2">
          <input type="hidden" name="grup" value={group.id} />
          <input type="date" name="tarih" defaultValue={ymd} className="input h-12 w-44" aria-label="Tarih" />
          <button className="btn-secondary h-12">Göster</button>
        </form>
      </div>
      {pickable.length > 0 && (
        <form key={`${saved ?? ""}-${came.length}`} action={saveAttendance} className="space-y-4">
          <input type="hidden" name="date" value={ymd} />
          <input type="hidden" name="back" value={back} />
          <p className="text-sm text-slate-500">{taken ? "Sonradan gelen olursa dokunup tekrar kaydedin." : "Gelen sporculara dokunun (yeşil = geldi)."}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pickable.map((m) => {
              const expected = m.trainingDays.includes(isoDay(date));
              return (
                <label key={m.id} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white p-4 text-lg font-semibold has-checked:border-emerald-600 has-checked:bg-emerald-600 has-checked:text-white">
                  <input type="hidden" name="memberId" value={m.id} />
                  <input type="checkbox" name="present" value={m.id} className="h-6 w-6 accent-white" />
                  <span className="flex-1">{m.firstName} {m.lastName}</span>
                  {expected && <span className="rounded-full bg-black/10 px-2 py-0.5 text-xs font-medium">günü</span>}
                </label>
              );
            })}
          </div>
          <AttendanceSaveButton saved={saved} />
        </form>
      )}
      {members.length === 0 && <p className="card text-slate-500">Bu grupta aktif sporcu yok.</p>}
      {taken && (
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="card space-y-2">
            <h2 className="text-lg font-bold text-emerald-700">✓ Gelenler ({came.length})</h2>
            {came.length === 0 && <p className="text-sm text-slate-500">Kimse işaretlenmedi.</p>}
            <ul className="divide-y divide-slate-100">
              {came.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-medium">{m.firstName} {m.lastName}</span>
                  <form action={setAttendance.bind(null, m.id, ymd, false, back)}>
                    <button className="rounded-lg px-2 py-1 text-xs text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">Gelmedi yap</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
          <section className="card space-y-2">
            <h2 className="text-lg font-bold text-red-600">✗ Gelmeyenler ({missed.length})</h2>
            {missed.length === 0 && <p className="text-sm text-slate-500">Herkes geldi.</p>}
            <ul className="divide-y divide-slate-100">
              {missed.map((m) => (
                <li key={m.id} className="py-2 font-medium">{m.firstName} {m.lastName}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
