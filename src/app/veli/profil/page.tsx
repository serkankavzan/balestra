import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/components/format";
import { LogoutButton } from "@/components/logout-button";
import { addDays, CLUB_TEMPLATES, DAYS, docKindLabel, PARENT_DOCS, todayTR, weekStart } from "@/lib/profile";
import { parseSchedule } from "@/lib/events";
import { ParentDocRow } from "./doc-row";
import { MemberAvatar } from "@/components/member-avatar";
import { KVKK_TITLE, KVKK_VERSION, kvkkText } from "@/lib/kvkk";
import { KvkkCard } from "./kvkk-card";

export const metadata: Metadata = { title: "Profil" };

const HEAD: Record<string, string> = {
  istanbul: "from-sky-500 to-blue-800",
  ankara: "from-rose-500 to-red-800",
  izmir: "from-emerald-500 to-teal-800",
};
const headFor = (branch: string) => {
  const n = branch.toLocaleLowerCase("tr");
  return n.includes("istanbul") ? HEAD.istanbul : n.includes("ankara") ? HEAD.ankara : n.includes("izmir") ? HEAD.izmir : "from-slate-500 to-slate-800";
};

/** Başlıklı beyaz kutu (iOS ayarlar listesi gibi). */
function Section({ icon, title, right, children }: { icon: string; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-base">{icon}</span>
        <h2 className="flex-1 font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Info({ icon, k, v }: { icon: string; k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
      <span className="text-lg">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{k}</p>
        <p className="truncate text-sm font-semibold text-slate-800">{v || "—"}</p>
      </div>
    </div>
  );
}

function Stat({ label, held, came, tone }: { label: string; held: number; came: number; tone: string }) {
  const pct = held ? Math.round((came / held) * 100) : 0;
  return (
    <div className={`rounded-2xl p-3 text-white ${tone}`}>
      <p className="text-xs font-semibold text-white/80">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{came}<span className="text-base font-semibold text-white/70">/{held}</span></p>
      <p className="text-[11px] text-white/80">{held ? `antrenmana geldi · %${pct}` : "yoklama yok"}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export default async function ParentProfile() {
  const user = await requireUser(["PARENT"]);
  // Seyahat izin belgesinin hazır formu her zaman var; yönetici panelden kendi dosyasıyla değiştirebilir
  const templates = CLUB_TEMPLATES.map((t) => ({ kind: t.key }));
  const today = todayTR();
  const monday = weekStart(today);
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      branch: true,
      group: true,
      attendance: { where: { date: { gte: yearStart, lte: today } } },
      documents: { select: { id: true, kind: true, title: true, fileName: true, createdAt: true }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { firstName: "asc" },
  });
  const consents = await db.kvkkConsent.findMany({ where: { userId: user.id, version: KVKK_VERSION, memberId: { in: children.map((c) => c.id) } }, select: { memberId: true, createdAt: true } });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Profil</h1>
      {children.map((c) => {
        // Yoklama alınan her gün "antrenman oldu" sayılır; present = geldi
        const stat = (from: Date) => {
          const f = c.startDate > from ? c.startDate : from;
          const list = c.attendance.filter((a) => a.date >= f);
          return { held: list.length, came: list.filter((a) => a.present).length };
        };
        const week = stat(monday), month = stat(monthStart), year = stat(yearStart);
        const sched = parseSchedule(c.group?.schedule ?? []);
        const fixedDays = sched.length ? [...new Set(sched.map((s) => s.day))] : c.trainingDays;
        const lic = c.licenseValidUntil;
        const licState = !lic ? null : lic < today ? "expired" : lic < addDays(today, 30) ? "soon" : "ok";
        const docsDone = PARENT_DOCS.filter((d) => c.documents.some((x) => x.kind === d.key)).length;
        const clubDocs = c.documents.filter((x) => !PARENT_DOCS.some((d) => d.key === x.kind));
        const consent = consents.find((k) => k.memberId === c.id);
        return (
          <div key={c.id} className="space-y-4">
            {/* Sporcu kartı */}
            <div className={`rounded-3xl bg-linear-to-br ${headFor(c.branch.name)} p-5 text-white shadow-lg`}>
              <div className="flex items-center gap-4">
                <MemberAvatar member={c} size={76} branch={c.branch.name} />
                <div className="min-w-0">
                  <p className="truncate text-xl font-bold">{c.firstName} {c.lastName}</p>
                  <p className="text-sm text-white/85">{c.branch.name}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">{c.group?.name ?? "Grup yok"}</span>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">Başlama: {c.startDate.getUTCFullYear()}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Antrenman günleri ve saatleri */}
            <Section icon="🗓️" title="Antrenman günleri">
              <div className="grid grid-cols-7 gap-1 px-3 pt-3">
                {DAYS.map((d) => {
                  const on = fixedDays.includes(d.n);
                  return (
                    <span key={d.n} className={`rounded-lg py-1.5 text-center text-xs font-bold ${on ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-400"}`}>{d.short}</span>
                  );
                })}
              </div>
              {sched.length ? (
                <ul className="grid grid-cols-2 gap-2 p-3">
                  {sched.map((x, i) => (
                    <li key={i} className="rounded-xl bg-brand-50 px-3 py-2">
                      <p className="text-xs font-semibold text-brand-700">{DAYS[x.day - 1].long}</p>
                      <p className="text-base font-bold tabular-nums text-slate-800">{x.start}{x.end ? `–${x.end}` : ""}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-3 text-sm text-slate-500">Grubun antrenman saatleri henüz girilmedi.</p>
              )}
            </Section>

            {/* Katılım */}
            <Section icon="📊" title="Antrenmana katılım">
              <div className="grid grid-cols-3 gap-2 p-3">
                <Stat label="Bu hafta" {...week} tone="bg-linear-to-br from-violet-500 to-violet-700" />
                <Stat label="Bu ay" {...month} tone="bg-linear-to-br from-sky-500 to-blue-700" />
                <Stat label={`${today.getUTCFullYear()} yılı`} {...year} tone="bg-linear-to-br from-emerald-500 to-teal-700" />
              </div>
              <p className="px-4 pb-3 text-[11px] text-slate-400">Yoklama alınan antrenmanlar sayılır; kulübe başlama tarihinden öncesi sayılmaz.</p>
            </Section>

            {!consent ? (
              <KvkkCard memberId={c.id} memberName={`${c.firstName} ${c.lastName}`} title={KVKK_TITLE} text={kvkkText(`${c.firstName} ${c.lastName}`, user.name)} />
            ) : (
            <>
            {/* Kişisel bilgiler */}
            <Section icon="👤" title="Kişisel bilgiler"
              right={<Link href={`/veli/profil/sporcu/${c.id}`} className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">✏️ Düzenle</Link>}>
              <div className="grid grid-cols-2 gap-2 p-3">
                <Info icon="🎂" k="Doğum tarihi" v={c.birthDate && fmtDate(c.birthDate)} />
                <Info icon="🏫" k="Okul" v={c.school} />
                <Info icon="📱" k="Sporcunun telefonu" v={c.phone} />
                <Info icon="✉️" k="Sporcunun e-postası" v={c.email} />
                <Info icon="👩" k="Anne" v={c.motherName} />
                <Info icon="👨" k="Baba" v={c.fatherName} />
                <Info icon="🤺" k="Kulübe başlama" v={String(c.startDate.getUTCFullYear())} />
                <Info icon="🪪" k="Lisans no" v={c.licenseNo} />
              </div>
              {licState && licState !== "ok" && (
                <p className={`mx-3 mb-3 rounded-lg p-2 text-sm ${licState === "expired" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                  {licState === "expired" ? "Lisans vizesinin süresi dolmuş." : `Lisans vizesi ${lic && fmtDate(lic)} tarihinde bitiyor.`}
                </p>
              )}
            </Section>

            {/* Velinin yükleyeceği belgeler */}
            <Section icon="📎" title="Belgeler"
              right={<span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${docsDone === PARENT_DOCS.length ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>{docsDone}/{PARENT_DOCS.length} yüklendi</span>}>
              <p className="px-4 pt-2 text-xs text-slate-500">Telefonla fotoğrafını çekip yükleyin. Kimlik ve lisansın ön yüzü yeterli.</p>
              {templates.map((t) => (
                <div key={t.kind} className="mx-3 mt-3 flex items-center gap-3 rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
                  <span className="text-2xl">📄</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{CLUB_TEMPLATES.find((x) => x.key === t.kind)?.label ?? "Form"} (boş form)</p>
                    <p className="text-xs text-slate-500">İndirin, imzalayın, aşağıdan fotoğrafını yükleyin.</p>
                  </div>
                  <a href={`/api/kulup-belge/${t.kind}?indir=1`} className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white">⬇ İndir</a>
                </div>
              ))}
              <div className="divide-y divide-slate-100">
                {PARENT_DOCS.map((d) => (
                  <ParentDocRow key={d.key} memberId={c.id} kind={d.key} label={d.label} hint={d.hint}
                    docId={c.documents.find((x) => x.kind === d.key)?.id ?? null} />
                ))}
              </div>
            </Section>

            <p className="text-center text-[11px] text-white/70">🔏 KVKK formu {fmtDate(consent.createdAt)} tarihinde onaylandı.</p>
            </>
            )}
            {/* Kulübün yüklediği sözleşmeler: veli indirebilir, silemez */}
            <Section icon="📄" title="Sözleşme ve belgeler">
              {clubDocs.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">Kulüp henüz sözleşme yüklemedi.</p>
              ) : (
                <ul className="space-y-2 p-3">
                  {clubDocs.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100 text-xs font-bold text-red-700">PDF</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{d.title}</p>
                        <p className="text-xs text-slate-500">{docKindLabel(d.kind)} · {fmtDate(d.createdAt)}</p>
                      </div>
                      <a href={`/api/belge/${d.id}`} target="_blank" className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-brand-700 ring-1 ring-slate-200">Aç</a>
                      <a href={`/api/belge/${d.id}?indir=1`} className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white">İndir</a>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        );
      })}

      {/* Veli hesabı */}
      <Section icon="🔐" title="Veli hesabım"
        right={<Link href="/veli/profil/duzenle" className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">✏️ Düzenle</Link>}>
        <div className="grid grid-cols-1 gap-2 p-3">
          <Info icon="🙋" k="Ad soyad" v={user.name} />
          <Info icon="📞" k="Telefon" v={user.phone} />
          <Info icon="✉️" k="Giriş e-postası" v={user.email} />
        </div>
        <Link href="/veli/profil/sifre" className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm font-medium text-slate-700">
          🔒 Şifre değiştir <span className="text-slate-400">›</span>
        </Link>
      </Section>
      <div className="text-center"><LogoutButton className="!text-white/80" /></div>
    </div>
  );
}
