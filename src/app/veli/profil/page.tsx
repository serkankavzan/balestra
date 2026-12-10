import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/components/format";
import { LogoutButton } from "@/components/logout-button";
import { addDays, DAYS, docKindLabel, todayTR, weekStart } from "@/lib/profile";
import { MemberAvatar } from "@/components/member-avatar";
import Link from "next/link";

export const metadata: Metadata = { title: "Profil" };

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  if (!v) return null;
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-slate-500">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  );
}

export default async function ParentProfile() {
  const user = await requireUser(["PARENT"]);
  const today = todayTR();
  const monday = weekStart(today);
  const since = addDays(monday, -21);
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      branch: true,
      group: true,
      attendance: { where: { date: { gte: since } } },
      documents: { select: { id: true, kind: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { firstName: "asc" },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Profil</h1>
      {children.map((c) => {
        const byDay = new Map(c.attendance.map((a) => [a.date.toISOString().slice(0, 10), a.present]));
        const last4 = c.attendance.filter((a) => a.present).length;
        const lic = c.licenseValidUntil;
        const licState = !lic ? null : lic < today ? "expired" : lic < addDays(today, 30) ? "soon" : "ok";
        return (
          <div key={c.id} className="space-y-3">
            <div className="card space-y-1">
              <div className="flex items-center gap-3">
                <MemberAvatar member={c} size={72} branch={c.branch.name} />
                <div>
                  <p className="text-lg font-bold">{c.firstName} {c.lastName}</p>
                  <p className="text-sm text-slate-600">{c.branch.name}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">Grup: {c.group?.name ?? "—"}</span>
                {c.memberGroup && <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold">{c.memberGroup}</span>}
              </div>
            </div>

            <div className="card space-y-3">
              <h2 className="font-semibold">Antrenman günleri</h2>
              <div className="grid grid-cols-7 gap-1.5">
                {DAYS.map((d) => (
                  <span key={d.n} className={`rounded-lg py-2 text-center text-sm font-semibold ${c.trainingDays.includes(d.n) ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-400"}`}>{d.short}</span>
                ))}
              </div>
              {c.trainingDays.length === 0 && <p className="text-xs text-slate-500">Kulüp henüz gün belirlemedi.</p>}
              <h2 className="pt-2 font-semibold">Bu hafta geldiği günler</h2>
              <div className="grid grid-cols-7 gap-1.5">
                {DAYS.map((d, i) => {
                  const day = addDays(monday, i);
                  const st = byDay.get(day.toISOString().slice(0, 10));
                  return (
                    <span key={d.n} className={`rounded-lg py-2 text-center text-sm font-semibold ${st === true ? "bg-emerald-600 text-white" : st === false ? "bg-red-100 text-red-700" : "bg-slate-50 text-slate-400"}`}>
                      {d.short}<br />{st === true ? "✓" : st === false ? "✕" : "·"}
                    </span>
                  );
                })}
              </div>
              <p className="text-sm text-slate-600">Son 4 haftada <b>{last4}</b> antrenmana geldi.</p>
            </div>

            <div className="card">
              <h2 className="mb-1 font-semibold">Lisans</h2>
              {c.licenseNo || lic ? (
                <>
                  <Row k="Lisans no" v={c.licenseNo} />
                  <Row k="Vize bitiş" v={lic && fmtDate(lic)} />
                  {licState === "expired" && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">Lisans vizesinin süresi dolmuş.</p>}
                  {licState === "soon" && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">Lisans vizesi 30 gün içinde bitiyor.</p>}
                </>
              ) : (
                <p className="text-sm text-slate-500">Lisans bilgisi girilmemiş.</p>
              )}
            </div>

            <div className="card">
              <div className="mb-1 flex items-center justify-between gap-2">
                <h2 className="font-semibold">Kişisel bilgiler</h2>
                <Link href={`/veli/profil/sporcu/${c.id}`} className="rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700">✏️ Düzenle</Link>
              </div>
              <div className="divide-y divide-slate-100">
                <Row k="Doğum tarihi" v={c.birthDate && fmtDate(c.birthDate)} />
                <Row k="Okul" v={c.school} />
                <Row k="Telefon" v={c.phone} />
                <Row k="E-posta" v={c.email} />
                <Row k="Adres" v={c.address} />
                <Row k="Anne" v={c.motherName && `${c.motherName}${c.motherPhone ? ` · ${c.motherPhone}` : ""}`} />
                <Row k="Baba" v={c.fatherName && `${c.fatherName}${c.fatherPhone ? ` · ${c.fatherPhone}` : ""}`} />
                <Row k="Acil durum" v={c.emergencyName && `${c.emergencyName}${c.emergencyRelation ? ` (${c.emergencyRelation})` : ""}${c.emergencyPhone ? ` · ${c.emergencyPhone}` : ""}`} />
                <Row k="Kulübe başlama" v={fmtDate(c.startDate)} />
              </div>
              <p className="mt-2 text-xs text-slate-500">Doğum tarihi veya kulübe başlama tarihi yanlışsa kulübe bildirin.</p>
            </div>

            <div className="card">
              <h2 className="mb-2 font-semibold">Sözleşmeler ve belgeler</h2>
              {c.documents.length === 0 ? (
                <p className="text-sm text-slate-500">Henüz belge yüklenmedi.</p>
              ) : (
                <ul className="space-y-2">
                  {c.documents.map((d) => (
                    <li key={d.id}>
                      <a href={`/api/belge/${d.id}`} target="_blank" className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                        <span className="rounded-lg bg-white px-2 py-1 text-xs font-semibold">{docKindLabel(d.kind)}</span>
                        <span className="flex-1 font-medium text-brand-700">{d.title}</span>
                        <span className="text-xs text-slate-500">{fmtDate(d.createdAt)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        );
      })}

      <h2 className="pt-2 text-lg font-bold">Veli hesabım</h2>
      <div className="card">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="font-semibold">Bilgilerim</h3>
          <Link href="/veli/profil/duzenle" className="rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700">✏️ Düzenle</Link>
        </div>
        <div className="divide-y divide-slate-100">
          <Row k="Ad soyad" v={user.name} />
          <Row k="Telefon" v={user.phone || "—"} />
          <Row k="Giriş e-postası" v={user.email} />
        </div>
        <Link href="/veli/profil/sifre" className="mt-2 inline-block text-sm text-slate-500 underline">🔒 Şifre değiştir</Link>
      </div>
      <div className="text-center"><LogoutButton /></div>
    </div>
  );
}
