import { lessonCount } from "@/lib/lessons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { memberBalances } from "@/lib/balance";
import { PANEL_ROLES, requireUser } from "@/lib/auth";
import { TrainerMemberView } from "./trainer-view";
import { fmtDate, InvoiceAmount, InvoiceStatusBadge, money } from "@/components/format";
import { openLessonPackage } from "../../ozel-ders/actions";
import { PackageForm } from "../../ozel-ders/package-form";
import { lessonPackagePrices } from "@/lib/lessons";
import { MemberAvatar } from "@/components/member-avatar";
import { MemberPhotoUpload } from "./photo-upload";
import { removeMemberPhoto } from "../../actions";
import { cancelInvoice, deleteDocument, markInvoicesPaid, recordLesson, undoLesson, setMemberFee, setMemberStatus, undoMemberLeft } from "../../actions";
import { LeftButton, StatusButton } from "./left-button";
import { ChargePicker } from "./charge-picker";
import { getCatalog } from "@/lib/catalog-server";
import { GuardianForm } from "./guardian-form";
import { GuardianEdit } from "./guardian-edit";
import { ProfileSection } from "./profile-section";
import { DocQuickUpload } from "./doc-quick-upload";
import { SectionBox } from "./section-box";
import { OpenOnHash } from "./clear-field";
import { AddressRow, ContactCard } from "./contact-card";
import { addDays, daysLabel, DOC_KINDS, todayTR } from "@/lib/profile";
import { fmtTime } from "@/lib/events";
import { cityColor } from "@/lib/branch-color";
import { markLuca } from "../../faturalar/actions";
import { ConfirmButton } from "../../faturalar/confirm-button";

/** Cari satırında fatura durumu + "Fatura kes" (Serkan 2026-12-11): basınca kalem Fatura Kes › Kesilecek'e düşer. */
function LucaCell({ i, today }: { today: Date; i: { id: string; type: string; status: string; amount: unknown; dueDate: Date; lucaStatus: string | null; lucaNo: string | null; lucaExportedAt: Date | null; lucaConfirmedAt: Date | null } }) {
  if (i.status === "CANCELLED" || i.status === "PENDING" || Number(i.amount) <= 0) return null;
  const pill = (cls: string, t: string) => <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{t}</span>;
  if (i.lucaExportedAt) return i.lucaConfirmedAt
    ? <span className="whitespace-nowrap rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-300" title="Luca'da kesildi (onaylandı)">✅ Fatura {i.lucaNo}</span>
    : <span className="whitespace-nowrap rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200" title="Excel'e aktarıldı, Luca onayı bekleniyor">🟡 {i.lucaNo} · onay bekliyor</span>;
  if (i.lucaStatus === "CUT" || (i.lucaStatus === null && i.type === "AİDAT" && i.dueDate < today)) return pill("bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200", "Kesilecek");
  return (
    <span className="flex items-center gap-1.5">
      {i.lucaStatus === "SKIP" && pill("bg-rose-50 text-rose-700", "Kesilmeyecek")}
      {i.lucaStatus === "HIDDEN" && pill("bg-slate-100 text-slate-600", "Silindi")}
      <button formAction={markLuca.bind(null, i.id, "kesilecek")} className="whitespace-nowrap rounded-md bg-brand-700 px-2 py-0.5 text-[11px] font-semibold text-white">🧾 Fatura kes</button>
    </span>
  );
}

export default async function MemberPage({ params, searchParams }: PageProps<"/panel/uyeler/[id]">) {
  const user = await requireUser(PANEL_ROLES);
  const { id } = await params;
  if (user.role === "TRAINER") return <TrainerMemberView id={id} clubId={user.clubId} />;
  const sp = await searchParams;
  const since = addDays(todayTR(), -27);
  const member = await db.member.findFirst({
    where: { id, clubId: user.clubId },
    include: {
      branch: true,
      group: true,
      guardians: { include: { user: true } },
      invoices: { orderBy: { dueDate: "desc" } },
      lessonPackages: { include: { uses: { orderBy: { date: "desc" } } }, orderBy: { createdAt: "desc" } },
      documents: { select: { id: true, kind: true, title: true, fileName: true, size: true, createdAt: true }, orderBy: { createdAt: "desc" } },
      attendance: { where: { date: { gte: since } }, orderBy: { date: "desc" } },
      registrations: { include: { event: true }, where: { event: { startsAt: { gte: since } } } },
      coachSlots: { include: { coach: true }, where: { startsAt: { gte: since } }, orderBy: { startsAt: "asc" } },
    },
  });
  if (!member) notFound();
  const catalog = await getCatalog(user.clubId);
  const kvkk = await db.kvkkConsent.findMany({ where: { memberId: member.id }, orderBy: { createdAt: "desc" }, select: { id: true, parentName: true, createdAt: true } });
  const groups = await db.trainingGroup.findMany({ where: { clubId: user.clubId, branchId: member.branchId }, orderBy: { name: "asc" } });
  const presentDays = member.attendance.filter((a) => a.present);
  const open = member.invoices.filter((i) => i.status === "OPEN");
  const back = `/panel/uyeler/${member.id}`;
  const now = new Date();
  const thisMonthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const futureOpen = open.filter((i) => i.dueDate > thisMonthEnd).length;

  const guardianIds = member.guardians.map((g) => g.userId);
  const siblings = guardianIds.length
    ? await db.member.findMany({
        where: { clubId: user.clubId, id: { not: member.id }, guardians: { some: { userId: { in: guardianIds } } } },
        include: { group: true },
        orderBy: { firstName: "asc" },
      })
    : [];
  const packagedInvoices = new Set(member.lessonPackages.map((p) => p.invoiceId).filter(Boolean));
  const lessonPrices = await lessonPackagePrices(user.clubId);
  const lessonInvoices = member.invoices.filter((i) => i.type === "ÖZEL DERS" && i.status !== "CANCELLED" && !packagedInvoices.has(i.id));
  const bals = await memberBalances(user.clubId, [member.id, ...siblings.map((s) => s.id)]);
  const balance = bals.get(member.id)?.balance ?? 0;
  // Kardeşler aynı veli hesabını kullanır: ödeme birinin adına girilse de aile bakiyesi doğru görünür
  const familyBalance = [member.id, ...siblings.map((s) => s.id)].reduce((t, id) => t + (bals.get(id)?.balance ?? 0), 0);
  const city = cityColor(member.branch.name);
  const lessonsLeft = member.lessonPackages.reduce((t, p) => t + Math.max(0, p.total - p.uses.length), 0);
  const infoTiles = [
    { icon: "🏁", label: "Kulübe başlama", value: fmtDate(member.startDate) },
    { icon: "🎂", label: "Doğum", value: member.birthDate ? fmtDate(member.birthDate) : "—" },
    { icon: "🏷️", label: "Kategori", value: member.memberGroup || "—" },
    { icon: "📞", label: "Telefon", value: member.phone || "—" },
    { icon: "🏫", label: "Okul", value: member.school || "—" },
  ];
  return (
    <div className="space-y-3">
      {/* Sporcu kartı: kompakt başlık + anlaşılan aidat en üstte (Serkan 2026-12-11) */}
      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <div className={`h-1.5 ${city.solid}`} />
        <div className="flex flex-wrap items-center gap-4 p-3">
          <div className="flex w-32 shrink-0 flex-col items-center gap-1.5">
            {member.photoVersion > 0 ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/sporcu-foto/${member.id}?v=${member.photoVersion}`} alt="" className="h-36 w-32 object-contain" />
            ) : (
              <div className="grid h-36 w-32 place-items-center"><MemberAvatar member={member} size={96} branch={member.branch.name} /></div>
            )}
            <div className={`grid w-full gap-1 ${member.photoVersion > 0 ? "grid-cols-2" : "grid-cols-1"}`}>
              <MemberPhotoUpload memberId={member.id} hasPhoto={member.photoVersion > 0} />
              {member.photoVersion > 0 && (
                <form action={removeMemberPhoto.bind(null, member.id)}>
                  <ConfirmButton confirm="Sporcunun fotoğrafı kaldırılsın mı?" className="flex h-7 w-full items-center justify-center gap-1 rounded-md bg-white text-[11px] font-semibold text-rose-700 ring-1 ring-slate-300 hover:bg-rose-50">🗑 Kaldır</ConfirmButton>
                </form>
              )}
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{member.firstName} {member.lastName}</h1>
              <a href="#bilgiler" className="rounded-lg bg-slate-700 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800">✏️ Düzenle</a>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold text-white ${city.solid}`}>📍 {member.branch.name}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${city.soft}`}>👥 {member.group?.name ?? "Grup yok"}</span>
              {member.leftAt ? (
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">Ayrıldı</span>
              ) : member.status === "ACTIVE" ? (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">● Aktif</span>
              ) : (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">● Pasif</span>
              )}
            </div>
          </div>
          {user.role === "ADMIN" && (
            <form action={setMemberFee} className="rounded-xl bg-amber-50 p-2.5 ring-2 ring-amber-300">
              <input type="hidden" name="memberId" value={member.id} />
              <label className="block text-xs font-bold uppercase tracking-wide text-amber-900">💰 Anlaşılan aylık aidat</label>
              <div className="mt-1 flex items-center gap-2">
                <input className="input h-9 w-32 text-base font-bold" name="monthlyFee" inputMode="decimal" defaultValue={member.monthlyFee?.toString() ?? ""} placeholder={member.group ? member.group.monthlyFee.toString() : ""} />
                <span className="text-sm font-semibold text-slate-700">TL</span>
                <button className="btn-primary h-9 rounded-lg px-3 text-sm">Kaydet</button>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">{member.monthlyFee != null ? "Sözleşme tutarı" : `Boş: grup aidatı ${member.group ? money(member.group.monthlyFee) : "yok"}`} · yalnızca yönetici görür</p>
            </form>
          )}
        </div>
        <div className="grid grid-cols-2 divide-slate-100 border-t border-slate-100 bg-slate-50 text-sm sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
          {infoTiles.map((t) => (
            <div key={t.label} className="px-4 py-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">{t.icon} {t.label}</p>
              <p className="truncate font-semibold text-slate-900" title={t.value}>{t.value}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 text-center">
          <a href="#borclar" className="px-2 py-1.5 hover:bg-slate-50">
            <span className="text-xs font-semibold text-slate-600">Bakiye </span>
            <b className={balance < 0 ? "text-rose-700" : balance > 0 ? "text-emerald-700" : "text-slate-700"}>{balance < 0 ? "−" : balance > 0 ? "+" : ""}{money(Math.abs(balance) / 100)}</b>
          </a>
          <a href="#yoklama" className="px-2 py-1.5 hover:bg-slate-50"><span className="text-xs font-semibold text-slate-600">Yoklama (4 hf) </span><b>{presentDays.length} gün</b></a>
          <a href="#ozel-ders" className="px-2 py-1.5 hover:bg-slate-50"><span className="text-xs font-semibold text-slate-600">Özel ders kalan </span><b className="text-violet-700">{lessonsLeft}</b></a>
        </div>
      </section>
      <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1">
        {[
          ["#iletisim", "📞 İletişim", "bg-sky-600"],
          ["#borclar", "💳 Borç ve Ödemeler", balance < 0 ? "bg-rose-600" : "bg-emerald-600"],
          ["#ozel-ders", "🎯 Özel Ders", "bg-violet-600"],
          ["#yoklama", "✅ Yoklama", "bg-teal-600"],
          ["#bilgiler", "📝 Bilgiler", "bg-slate-600"],
          ["#sozlesme", "📄 Belgeler", "bg-indigo-600"],
          ["#veliler", "🔑 Veli Hesapları", "bg-slate-600"],
        ].map(([href, label, bg]) => (
          <a key={href} href={href} className={`shrink-0 rounded-lg px-3 py-1 text-xs font-semibold text-white shadow-sm ${bg}`}>{label}</a>
        ))}
      </nav>
      {member.leftAt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-300 bg-slate-100 p-5">
          <div>
            <p className="text-lg font-bold">Bu sporcu {fmtDate(member.leftAt)} tarihinde kulüpten ayrıldı.</p>
            <p className="text-sm text-slate-600">
              Veli portalında görünmüyor.{member.leftNote && <> Not: {member.leftNote}</>}
            </p>
          </div>
          <form action={undoMemberLeft.bind(null, member.id)}>
            <button className="btn-secondary h-9 rounded-lg px-4 text-sm">Geri al (tekrar aktif yap)</button>
          </form>
        </div>
      )}
      <SectionBox id="iletisim" icon="📞" title="İletişim" tone="sky">
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl ring-1 ring-sky-200">
          <ContactCard title="Sporcu" name={`${member.firstName} ${member.lastName}`} phone={member.phone} email={member.email} del={{ memberId: member.id, kind: "sporcu" }} />
          <ContactCard title="Anne" name={member.motherName} phone={member.motherPhone} del={{ memberId: member.id, kind: "anne" }} />
          <ContactCard title="Baba" name={member.fatherName} phone={member.fatherPhone} del={{ memberId: member.id, kind: "baba" }} />
          <ContactCard title={`Acil${member.emergencyRelation ? ` (${member.emergencyRelation})` : ""}`} name={member.emergencyName} phone={member.emergencyPhone} del={{ memberId: member.id, kind: "acil" }} />
          {member.guardians.map((g) => (
            <ContactCard key={g.userId} title={`Veli hesabı (${g.relation})`} name={g.user.name} phone={g.user.phone} email={g.user.email} editHref={`#veli-${g.userId}`} />
          ))}
          {member.address && <AddressRow kind="ev" text={member.address} memberId={member.id} />}
          {member.workAddress && <AddressRow kind="is" text={member.workAddress} memberId={member.id} />}
        </div>

        {siblings.length > 0 && (
          <div>
            <p className="mb-1 text-sm text-slate-500">Kardeşleri (aynı veli hesabı)</p>
            <div className="flex flex-wrap gap-2">
              {siblings.map((k) => (
                <Link key={k.id} href={`/panel/uyeler/${k.id}`} className="rounded-full bg-violet-50 px-3 py-1.5 text-sm font-medium text-violet-800 ring-1 ring-violet-200">
                  {k.firstName} {k.lastName}{k.group && ` · ${k.group.name}`}{k.status !== "ACTIVE" && " (ayrıldı)"}
                </Link>
              ))}
            </div>
          </div>
        )}
      </SectionBox>
      <SectionBox id="borclar" icon="💳" title="Borç ve Ödemeler" tone={balance < 0 ? "rose" : "emerald"} right={<>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${balance < 0 ? "bg-white text-rose-700" : balance > 0 ? "bg-white text-emerald-700" : "bg-white text-slate-700"}`}>
              Bakiye {balance < 0 ? "−" : balance > 0 ? "+" : ""}{money(Math.abs(balance) / 100)}
            </span>
            {siblings.length > 0 && (
              <span className={`rounded-full px-3 py-1 text-sm font-bold ${familyBalance < 0 ? "bg-rose-600 text-white" : familyBalance > 0 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}>
                Aile bakiyesi (kardeşlerle) {familyBalance < 0 ? "−" : familyBalance > 0 ? "+" : ""}{money(Math.abs(familyBalance) / 100)}
              </span>
            )}
            <a href={`/panel/borc-ekle?sporcu=${member.id}`} className="rounded-lg bg-rose-800 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/40">+ Borç Ekle</a>
            <a href={`/panel/tahsilat?sporcu=${member.id}`} className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-brand-800">Tahsilat Gir</a>
            <a href={`/panel/uyeler/${member.id}/cari`} className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-emerald-800">⬇ Cari Excel</a>
      </>}>
        <form action={markInvoicesPaid}>
          <input type="hidden" name="back" value={back} />
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th></th><th>Tür</th><th>Açıklama</th><th>Tutar</th><th>Son gün</th><th>Durum</th>{user.role === "ADMIN" && <th>Fatura</th>}<th></th></tr></thead>
              <tbody>
                {member.invoices.map((i) => (
                  <tr key={i.id}>
                    <td>{i.status === "OPEN" && <input type="checkbox" name="invoiceId" value={i.id} aria-label="Seç" />}</td>
                    <td>{i.type}</td>
                    <td>{i.description ?? "-"}</td>
                    <td className="font-medium"><InvoiceAmount invoice={i} /></td>
                    <td>{fmtDate(i.dueDate)}</td>
                    <td><InvoiceStatusBadge invoice={i} />{i.paidAt && <span className="ml-2 text-xs text-slate-500">{fmtDate(i.paidAt)}</span>}</td>
                    {user.role === "ADMIN" && <td><LucaCell i={i} today={new Date(new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10))} /></td>}
                    <td>{i.status === "OPEN" && <button formAction={cancelInvoice.bind(null, i.id)} className="text-xs text-slate-500 hover:text-accent-500">İptal</button>}</td>
                  </tr>
                ))}
                {member.invoices.length === 0 && <tr><td colSpan={8} className="py-4 text-center text-slate-500">Kayıt yok.</td></tr>}
              </tbody>
            </table>
          </div>
          {open.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-600">Seçilenleri ödendi işaretle:</span>
              <button name="method" value="CASH" className="btn-secondary">Nakit</button>
              <button name="method" value="TRANSFER" className="btn-secondary">Havale/EFT</button>
            </div>
          )}
        </form>
        {!member.leftAt && (
          <ChargePicker
            memberId={member.id}
            items={catalog.map((c) => ({ category: c.category, name: c.name, price: c.price?.toString() ?? null }))}
            monthlyFee={(member.monthlyFee ?? member.group?.monthlyFee)?.toString() ?? null}
            year={now.getUTCFullYear()}
            month={now.getUTCMonth() + 1}
          />
        )}
      </SectionBox>
      {!member.leftAt && (
        <SectionBox id="ozel-ders" icon="🎯" title="Özel Ders Paketleri" tone="violet" right={<a href="/panel/ozel-ders" className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-violet-700">Özel Ders Takvimi ›</a>}>
          {lessonInvoices.map((inv) => {
            const n = lessonCount(inv.description ?? "") ?? 10;
            return inv.status === "PAID" ? (
              <form key={inv.id} action={openLessonPackage} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3">
                <input type="hidden" name="memberId" value={member.id} />
                <input type="hidden" name="invoiceId" value={inv.id} />
                <input type="hidden" name="size" value={n} />
                <input type="hidden" name="back" value={`/panel/uyeler/${member.id}#ozel-ders`} />
                <span className="text-sm text-emerald-900"><b>Ödemesi alındı:</b> {inv.description ?? "Özel ders"} ({money(Number(inv.amount))}). Paket henüz açılmadı, veli ve antrenör görmüyor.</span>
                <button className="btn-primary h-9 rounded-lg px-4 text-sm">{n} Derslik Paketi Aç</button>
              </form>
            ) : (
              <p key={inv.id} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <b>Ödeme bekleniyor:</b> {inv.description ?? "Özel ders"} ({money(Number(inv.amount))}). Ödeme alınınca burada &quot;Paketi Aç&quot; çıkar.
              </p>
            );
          })}
          <div className="rounded-xl bg-violet-50 p-3">
            <p className="mb-2 text-sm font-medium text-violet-900">Yeni paket aç: ödeme alındıysa yeşil, alınmadıysa sarı düğme (tutar carisine borç yazılır).</p>
            <PackageForm memberId={member.id} back={`/panel/uyeler/${member.id}#ozel-ders`} prices={lessonPrices} />
          </div>
          {member.lessonPackages.length === 0 && <p className="text-sm text-slate-500">Paket yok. Paket olmadan özel ders yazılamaz, veli de talep edemez.</p>}
          <div className="grid gap-3 lg:grid-cols-2">
            {member.lessonPackages.map((p) => {
              const left = Math.max(0, p.total - p.uses.length);
              return (
                <div key={p.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-sm text-slate-500">{fmtDate(p.createdAt)} · {p.uses.length}/{p.total} ders yapıldı</p>
                    </div>
                    <span className={`rounded-lg px-2.5 py-0.5 text-sm font-bold ${left ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500"}`}>
                      {left} kaldı
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-violet-600" style={{ width: `${(p.uses.length / p.total) * 100}%` }} />
                  </div>
                  {left > 0 && (
                    <form action={recordLesson.bind(null, p.id)} className="mt-3 flex flex-wrap gap-2">
                      <input type="date" name="date" defaultValue={new Date().toISOString().slice(0, 10)} className="input h-9 w-40 text-sm" />
                      <input name="note" placeholder="Not (antrenör vb.)" className="input h-9 flex-1 text-sm" />
                      <button className="btn-primary h-9 rounded-lg px-4 text-sm">✓ Ders Yapıldı</button>
                    </form>
                  )}
                  {p.uses.length > 0 && (
                    <ul className="mt-3 space-y-1 text-sm">
                      {p.uses.map((u, idx) => (
                        <li key={u.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                          <span>{p.uses.length - idx}. ders · {fmtDate(u.date)}{u.note && ` · ${u.note}`}</span>
                          <form action={undoLesson.bind(null, u.id)}><button className="text-xs text-slate-400 hover:text-accent-500">Geri al</button></form>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </SectionBox>
      )}
      <SectionBox id="yoklama" icon="✅" title="Yoklama (son 4 hafta)" tone="teal">
        <p className="text-sm text-slate-600">
          Antrenman günleri: <b>{daysLabel(member.trainingDays)}</b> · Son 4 haftada <b>{presentDays.length}</b> kez geldi
          {member.attendance.length > presentDays.length && <>, {member.attendance.length - presentDays.length} kez gelmedi</>}.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {member.attendance.map((a) => (
            <span key={a.id} className={`rounded-lg px-2 py-1 text-xs font-medium ${a.present ? "bg-emerald-100 text-emerald-800" : "bg-red-50 text-red-700"}`}>
              {fmtDate(a.date).slice(0, 5)} {a.present ? "✓" : "✕"}
            </span>
          ))}
          {member.attendance.length === 0 && <span className="text-sm text-slate-500">Henüz yoklama alınmadı.</span>}
        </div>
      </SectionBox>
      {(member.registrations.length > 0 || member.coachSlots.length > 0) && (
        <SectionBox icon="🏆" title="Müsabakalar ve Randevular" tone="amber">
          {member.registrations.map((r) => (
            <p key={r.id} className="text-sm">🏆 <b>{r.event.title}</b> · {fmtDate(r.event.startsAt)} · veli “Gideceğim” dedi</p>
          ))}
          {member.coachSlots.map((c) => (
            <p key={c.id} className="text-sm">🎓 Özel ders · {c.coach.name} · {fmtDate(c.startsAt)} {fmtTime(c.startsAt)}{c.status === "REQUESTED" ? " · onay bekliyor" : ""}</p>
          ))}
        </SectionBox>
      )}
      <SectionBox id="bilgiler" icon="📝" title="Sporcu Bilgilerini Düzenle" tone="slate" collapsible open={sp.kaydedildi === "1"} hint="Ad, iletişim, adres, lisans… tüm bilgiler · açmak için tıklayın">
        <ProfileSection member={member} groups={groups} saved={sp.kaydedildi === "1"} />
      </SectionBox>
      <OpenOnHash id="bilgiler" />
      <SectionBox id="sozlesme" icon="📄" title="Sözleşme ve Belgeler" tone="indigo" right={kvkk.length
        ? <Link href={`/panel/kvkk?form=${kvkk[0].id}`} className="rounded-lg bg-white px-2.5 py-0.5 text-xs font-bold text-emerald-700">🔏 KVKK onaylı · {kvkk[0].parentName} · {fmtDate(kvkk[0].createdAt)}</Link>
        : <span className="rounded-lg bg-amber-300 px-2.5 py-0.5 text-xs font-bold text-amber-950">🔏 KVKK onayı yok</span>}>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
          {DOC_KINDS.map((k) => {
            const docs = member.documents.filter((x) => x.kind === k.key);
            return (
              <div key={k.key} className={`flex items-center gap-1.5 rounded-lg px-2 py-1 ring-1 ${docs.length ? "bg-emerald-50 ring-emerald-200" : "bg-white ring-slate-200"}`}>
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${docs.length ? "bg-emerald-500 text-white" : "bg-rose-100 text-rose-600"}`}>{docs.length ? "✓" : "✕"}</span>
                <span className="min-w-0 flex-1 text-xs font-semibold leading-tight text-slate-800">
                  {docs.length ? (
                    <a href={`/api/belge/${docs[0].id}`} target="_blank" className="hover:underline" title={docs.map((d) => `${d.title} · ${fmtDate(d.createdAt)}`).join("\n")}>
                      {k.label}{docs.length > 1 && ` (${docs.length})`}
                    </a>
                  ) : k.label}
                </span>
                {docs.length > 0 && <form action={deleteDocument.bind(null, docs[0].id)}><button className="text-[10px] text-slate-400 hover:text-red-600" title="Son yükleneni sil">✕</button></form>}
                <DocQuickUpload memberId={member.id} kind={k.key} has={docs.length > 0} />
              </div>
            );
          })}
        </div>
      </SectionBox>
      <SectionBox id="veliler" icon="🔑" title="Veli Hesapları (giriş)" tone="slate">
        {member.guardians.length === 0 ? (
          <p className="text-sm text-slate-600">Veli eklenmemiş. Veli eklenince uygulamaya girip ödeme yapabilir.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {member.guardians.map((g) => <GuardianEdit key={g.userId} g={g} memberId={member.id} />)}
          </div>
        )}
        <details className="rounded-lg ring-1 ring-slate-200">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-brand-700">+ Yeni veli ekle / bağla</summary>
          <div className="p-3">
        <GuardianForm memberId={member.id} />
          </div>
        </details>
      </SectionBox>
      {!member.leftAt && (
        <SectionBox id="durum" icon="⚙️" title="Sporcu Durumu" tone="slate">
          <p className="text-sm text-slate-600">Sporcu kulüpten ayrıldıysa ya da ara verdiyse buradan işaretleyin.</p>
              <div className="flex flex-wrap gap-2">
                <LeftButton memberId={member.id} name={`${member.firstName} ${member.lastName}`}
                  guardianCount={member.guardians.length} futureCount={futureOpen} />
                <StatusButton action={setMemberStatus.bind(null, member.id, member.status === "ACTIVE" ? "PASSIVE" : "ACTIVE")}
                  name={`${member.firstName} ${member.lastName}`} toPassive={member.status === "ACTIVE"} />
              </div>
        </SectionBox>
      )}
    </div>
  );
}
