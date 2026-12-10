import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { MemberAvatar } from "@/components/member-avatar";
import { cityColor } from "@/lib/branch-color";
import { fmtDate } from "@/components/format";
import { daysLabel } from "@/lib/profile";

/** Antrenörün gördüğü sporcu sayfası: tüm şubeler, yalnızca okuma, finans yok (Serkan 2026-12-10). */
export async function TrainerMemberView({ id, clubId }: { id: string; clubId: string }) {
  const m = await db.member.findFirst({
    where: { id, clubId },
    include: { branch: true, group: true, guardians: { include: { user: true } } },
  });
  if (!m) notFound();
  const city = cityColor(m.branch.name);
  const tel = (p?: string | null) => (p ? <a href={`tel:${p}`} className="font-semibold text-brand-700 underline">{p}</a> : <span className="text-slate-400">—</span>);
  const tiles = [
    { icon: "🏁", label: "Kulübe başlama", value: fmtDate(m.startDate) },
    { icon: "🎂", label: "Doğum", value: m.birthDate ? fmtDate(m.birthDate) : "—" },
    { icon: "🏷️", label: "Kategori", value: m.memberGroup || "—" },
    { icon: "🪪", label: "Lisans no", value: m.licenseNo || "—" },
    { icon: "🏫", label: "Okul", value: m.school || "—" },
  ];
  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className={`h-3 ${city.solid}`} />
        <div className="flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:text-left">
          <MemberAvatar member={m} size={112} branch={m.branch.name} />
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{m.firstName} {m.lastName}</h1>
            <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
              <span className={`rounded-full px-3 py-1 text-sm font-semibold text-white ${city.solid}`}>📍 {m.branch.name}</span>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${city.soft}`}>👥 {m.group?.name ?? "Grup yok"}</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50 p-4 sm:grid-cols-3">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{t.icon} {t.label}</p>
              <p className="mt-0.5 truncate font-semibold text-slate-800" title={t.value}>{t.value}</p>
            </div>
          ))}
          {m.trainingDays.length > 0 && (
            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">📅 Antrenman günleri</p>
              <p className="mt-0.5 font-semibold text-slate-800">{daysLabel(m.trainingDays)}</p>
            </div>
          )}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">📞 İletişim</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-sm text-slate-500">Anne</p>
            <p className="text-base font-semibold">{m.motherName || "—"}</p>
            <p>{tel(m.motherPhone)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-sm text-slate-500">Baba</p>
            <p className="text-base font-semibold">{m.fatherName || "—"}</p>
            <p>{tel(m.fatherPhone)}</p>
          </div>
          {m.phone && (
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Sporcunun telefonu</p>
              <p>{tel(m.phone)}</p>
            </div>
          )}
          {m.emergencyName && (
            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-sm text-amber-700">Acil durum</p>
              <p className="text-base font-semibold">{m.emergencyName}{m.emergencyRelation && ` (${m.emergencyRelation})`}</p>
              <p>{tel(m.emergencyPhone)}</p>
            </div>
          )}
        </div>
        {m.guardians.length > 0 && (
          <div>
            <p className="mb-1 text-sm text-slate-500">Veli hesabı</p>
            <ul className="space-y-1 text-sm">
              {m.guardians.map((g) => (
                <li key={g.userId}><b>{g.user.name}</b> <span className="text-slate-500">({g.relation})</span>{g.user.phone && <> · {tel(g.user.phone)}</>}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
