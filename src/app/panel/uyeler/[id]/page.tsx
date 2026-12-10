import { lessonCount } from "@/lib/lessons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { memberBalances } from "@/lib/balance";
import { PANEL_ROLES, requireUser } from "@/lib/auth";
import { TrainerMemberView } from "./trainer-view";
import { fmtDate, InvoiceAmount, InvoiceStatusBadge, money } from "@/components/format";
import { openLessonPackage } from "../../ozel-ders/actions";
import { MemberAvatar } from "@/components/member-avatar";
import { MemberPhotoUpload } from "./photo-upload";
import { removeMemberPhoto } from "../../actions";
import { cancelInvoice, deleteDocument, markInvoicesPaid, recordLesson, undoLesson, setMemberFee, setMemberStatus, undoMemberLeft } from "../../actions";
import { LeftButton } from "./left-button";
import { ChargePicker } from "./charge-picker";
import { getCatalog } from "@/lib/catalog-server";
import { GuardianForm } from "./guardian-form";
import { ResetPasswordButton } from "./reset-password";
import { ProfileSection } from "./profile-section";
import { DocUpload } from "./doc-upload";
import { addDays, daysLabel, docKindLabel, PARENT_DOCS, todayTR } from "@/lib/profile";
import { fmtTime } from "@/lib/events";
import { cityColor } from "@/lib/branch-color";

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
    <div className="space-y-6">
      {/* Sporcu kartı: fotoğraf + ad + şube/grup, altında ayrı bilgi kutuları ve hızlı özet (Serkan 2026-12-10) */}
      <section className={`overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200`}>
        <div className={`h-3 ${city.solid}`} />
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
          <div className="flex flex-col items-center gap-2">
            <MemberAvatar member={member} size={112} branch={member.branch.name} />
            <div className="flex items-center gap-3">
              <MemberPhotoUpload memberId={member.id} hasPhoto={member.photoVersion > 0} />
              {member.photoVersion > 0 && <form action={removeMemberPhoto.bind(null, member.id)}><button className="text-xs text-slate-500 underline">Kaldır</button></form>}
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{member.firstName} {member.lastName}</h1>
            <div className="flex flex-wrap gap-2">
              <span className={`rounded-full px-3 py-1 text-sm font-semibold text-white ${city.solid}`}>📍 {member.branch.name}</span>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${city.soft}`}>👥 {member.group?.name ?? "Grup yok"}</span>
              {member.leftAt ? (
                <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-semibold text-slate-700">Ayrıldı</span>
              ) : member.status === "ACTIVE" ? (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">● Aktif</span>
              ) : (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800">● Pasif</span>
              )}
            </div>
            {!member.leftAt && (
              <div className="flex flex-wrap gap-2">
                <LeftButton memberId={member.id} name={`${member.firstName} ${member.lastName}`}
                  guardianCount={member.guardians.length} futureCount={futureOpen} />
                <form action={setMemberStatus.bind(null, member.id, member.status === "ACTIVE" ? "PASSIVE" : "ACTIVE")}>
                  <button className="btn-secondary h-12 rounded-xl">{member.status === "ACTIVE" ? "Pasife al" : "Aktif yap"}</button>
                </form>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-5">
          {infoTiles.map((t) => (
            <div key={t.label} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{t.icon} {t.label}</p>
              <p className="mt-0.5 truncate font-semibold text-slate-800" title={t.value}>{t.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100">
          <a href="#borclar" className="p-4 text-center hover:bg-slate-50">
            <p className="text-xs text-slate-500">Bakiye</p>
            <p className={`text-xl font-bold ${balance < 0 ? "text-rose-700" : balance > 0 ? "text-emerald-700" : "text-slate-700"}`}>
              {balance < 0 ? "−" : balance > 0 ? "+" : ""}{money(Math.abs(balance) / 100)}
            </p>
          </a>
          <a href="#yoklama" className="p-4 text-center hover:bg-slate-50">
            <p className="text-xs text-slate-500">Yoklama (4 hafta)</p>
            <p className="text-xl font-bold text-slate-800">{presentDays.length} gün</p>
          </a>
          <a href="#ozel-ders" className="p-4 text-center hover:bg-slate-50">
            <p className="text-xs text-slate-500">Özel ders kalan</p>
            <p className="text-xl font-bold text-violet-700">{lessonsLeft}</p>
          </a>
        </div>
      </section>

      <nav className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
        {[
          ["#iletisim", "👨‍👩‍👧 Veli ve İletişim"],
          ["#yoklama", "✅ Yoklama"],
          ["#bilgiler", "📝 Bilgiler"],
          ["#sozlesme", "📄 Sözleşme"],
          ["#ozel-ders", "🎯 Özel Ders"],
          ["#borclar", "💳 Borç ve Ödemeler"],
          ["#veliler", "🔑 Veli Hesapları"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-100">{label}</a>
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
            <button className="btn-secondary h-12 rounded-xl px-5">Geri al (tekrar aktif yap)</button>
          </form>
        </div>
      )}

      <section id="iletisim" className="card scroll-mt-24 space-y-4">
        <h2 className="text-lg font-semibold">👨‍👩‍👧 Veli ve İletişim</h2>
        {member.guardians.length === 0 && <p className="text-sm text-slate-500">Veli hesabı yok. Aşağıdaki Veliler bölümünden ekleyebilirsiniz.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {member.guardians.map((g) => (
            <div key={g.userId} className="rounded-xl bg-slate-50 p-4 text-sm">
              <p className="text-base font-semibold">{g.user.name} <span className="text-sm font-normal text-slate-500">({g.relation})</span></p>
              <p>✉️ <a href={`mailto:${g.user.email}`} className="text-brand-700 underline">{g.user.email}</a></p>
              {g.user.phone && <p>📞 <a href={`tel:${g.user.phone}`} className="text-brand-700 underline">{g.user.phone}</a></p>}
            </div>
          ))}
        </div>
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {member.motherName && <div><dt className="inline text-slate-500">Anne: </dt><dd className="inline">{member.motherName}{member.motherPhone && <> · <a href={`tel:${member.motherPhone}`} className="text-brand-700 underline">{member.motherPhone}</a></>}</dd></div>}
          {member.fatherName && <div><dt className="inline text-slate-500">Baba: </dt><dd className="inline">{member.fatherName}{member.fatherPhone && <> · <a href={`tel:${member.fatherPhone}`} className="text-brand-700 underline">{member.fatherPhone}</a></>}</dd></div>}
          {member.address && <div className="sm:col-span-2"><dt className="inline text-slate-500">Adres: </dt><dd className="inline">{member.address}</dd></div>}
          {member.emergencyName && <div className="sm:col-span-2"><dt className="inline text-slate-500">Acil durum: </dt><dd className="inline">{member.emergencyName}{member.emergencyRelation && ` (${member.emergencyRelation})`}{member.emergencyPhone && ` · ${member.emergencyPhone}`}</dd></div>}
        </dl>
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
      </section>

      <section id="yoklama" className="card scroll-mt-24 space-y-3">
        <h2 className="text-lg font-semibold">✅ Yoklama (son 4 hafta)</h2>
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
      </section>

      <ProfileSection member={member} groups={groups} saved={sp.kaydedildi === "1"} />

      <section id="sozlesme" className="card scroll-mt-24 space-y-3">
        <h2 className="text-lg font-semibold">📄 Sözleşme ve Belgeler</h2>
        {user.role === "ADMIN" && (
        <form action={setMemberFee} className="flex flex-wrap items-end gap-3 rounded-2xl bg-brand-50 p-4">
          <input type="hidden" name="memberId" value={member.id} />
          <div>
            <label className="label">Sözleşmede anlaşılan aylık aidat (TL)</label>
            <input className="input h-12 w-44 text-lg font-semibold" name="monthlyFee" inputMode="decimal" defaultValue={member.monthlyFee?.toString() ?? ""} placeholder={member.group ? member.group.monthlyFee.toString() : ""} />
          </div>
          <button className="btn-primary h-12 rounded-xl px-6">Kaydet</button>
          <p className="w-full text-xs text-slate-500">
            🔒 Bu tutarı yalnızca yönetici görür. Toplu Aidat yansıtılınca (ör. Ocak aidatı) bu sporcuya bu tutar yazılır (kardeş / aile indirimi buraya). Boş bırakılırsa grubun aidatı ({member.group ? money(member.group.monthlyFee) : "grup yok"}) uygulanır.
          </p>
        </form>
        )}
        <div className="flex flex-wrap gap-2">
          {PARENT_DOCS.map((d) => {
            const ok = member.documents.some((x) => x.kind === d.key);
            return (
              <span key={d.key} className={`rounded-full px-3 py-1 text-xs font-semibold ${ok ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>
                {ok ? "✓" : "✕"} {d.label}
              </span>
            );
          })}
        </div>
        {member.documents.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {member.documents.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2">
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold">{docKindLabel(d.kind)}</span>
                <a href={`/api/belge/${d.id}`} target="_blank" className="flex-1 font-medium text-brand-700 hover:underline">{d.title}</a>
                <span className="text-xs text-slate-500">{fmtDate(d.createdAt)} · {Math.ceil(d.size / 1024)} KB</span>
                <form action={deleteDocument.bind(null, d.id)}><button className="text-xs text-slate-400 hover:text-accent-500">Sil</button></form>
              </li>
            ))}
          </ul>
        )}
        <DocUpload memberId={member.id} />
      </section>

      {(member.registrations.length > 0 || member.coachSlots.length > 0) && (
        <section className="card space-y-2">
          <h2 className="text-lg font-semibold">Müsabakalar ve Özel Ders Randevuları</h2>
          {member.registrations.map((r) => (
            <p key={r.id} className="text-sm">🏆 <b>{r.event.title}</b> · {fmtDate(r.event.startsAt)} · veli “Gideceğim” dedi</p>
          ))}
          {member.coachSlots.map((c) => (
            <p key={c.id} className="text-sm">🎓 Özel ders · {c.coach.name} · {fmtDate(c.startsAt)} {fmtTime(c.startsAt)}{c.status === "REQUESTED" ? " · onay bekliyor" : ""}</p>
          ))}
        </section>
      )}

      {!member.leftAt && (
        <ChargePicker
          memberId={member.id}
          items={catalog.map((c) => ({ category: c.category, name: c.name, price: c.price?.toString() ?? null }))}
          monthlyFee={(member.monthlyFee ?? member.group?.monthlyFee)?.toString() ?? null}
          year={now.getUTCFullYear()}
          month={now.getUTCMonth() + 1}
        />
      )}

      {!member.leftAt && (
        <section className="card scroll-mt-24 space-y-3" id="ozel-ders">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">🎯 Özel Ders Paketleri</h2>
            <a href="/panel/ozel-ders" className="rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white">Özel Ders Takvimi ›</a>
          </div>
          {lessonInvoices.map((inv) => {
            const n = lessonCount(inv.description ?? "") ?? 10;
            return inv.status === "PAID" ? (
              <form key={inv.id} action={openLessonPackage} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3">
                <input type="hidden" name="memberId" value={member.id} />
                <input type="hidden" name="invoiceId" value={inv.id} />
                <input type="hidden" name="size" value={n} />
                <input type="hidden" name="back" value={`/panel/uyeler/${member.id}#ozel-ders`} />
                <span className="text-sm text-emerald-900"><b>Ödemesi alındı:</b> {inv.description ?? "Özel ders"} ({money(Number(inv.amount))}). Paket henüz açılmadı, veli ve antrenör görmüyor.</span>
                <button className="btn-primary h-11 rounded-xl px-5">{n} Derslik Paketi Aç</button>
              </form>
            ) : (
              <p key={inv.id} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <b>Ödeme bekleniyor:</b> {inv.description ?? "Özel ders"} ({money(Number(inv.amount))}). Ödeme alınınca burada &quot;Paketi Aç&quot; çıkar.
              </p>
            );
          })}
          <form action={openLessonPackage} className="flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 p-3">
            <input type="hidden" name="memberId" value={member.id} />
            <input type="hidden" name="back" value={`/panel/uyeler/${member.id}#ozel-ders`} />
            <span className="text-sm font-medium text-violet-900">Ödeme alındıysa paket açın:</span>
            {[10, 20].map((n) => (
              <label key={n} className="flex h-11 cursor-pointer items-center rounded-xl border-2 border-violet-200 bg-white px-4 font-semibold has-checked:border-violet-600 has-checked:bg-violet-600 has-checked:text-white">
                <input type="radio" name="size" value={n} defaultChecked={n === 10} className="sr-only" />{n === 20 ? "20'li" : "10'lu"}
              </label>
            ))}
            <button className="btn-primary h-11 rounded-xl px-5">Paketi Aç</button>
          </form>
          {member.lessonPackages.length === 0 && <p className="text-sm text-slate-500">Paket yok. Paket olmadan özel ders yazılamaz, veli de talep edemez.</p>}
          <div className="grid gap-4 lg:grid-cols-2">
            {member.lessonPackages.map((p) => {
              const left = Math.max(0, p.total - p.uses.length);
              return (
                <div key={p.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-sm text-slate-500">{fmtDate(p.createdAt)} · {p.uses.length}/{p.total} ders yapıldı</p>
                    </div>
                    <span className={`rounded-xl px-3 py-1 text-lg font-bold ${left ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500"}`}>
                      {left} kaldı
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-violet-600" style={{ width: `${(p.uses.length / p.total) * 100}%` }} />
                  </div>
                  {left > 0 && (
                    <form action={recordLesson.bind(null, p.id)} className="mt-3 flex flex-wrap gap-2">
                      <input type="date" name="date" defaultValue={new Date().toISOString().slice(0, 10)} className="input h-12 w-40" />
                      <input name="note" placeholder="Not (antrenör vb.)" className="input h-12 flex-1" />
                      <button className="btn-primary h-12 rounded-xl px-5 text-base">✓ Ders Yapıldı</button>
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
        </section>
      )}

      <section id="borclar" className="card scroll-mt-24">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">💳 Borç ve ödemeler</h2>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${balance < 0 ? "bg-rose-100 text-rose-800" : balance > 0 ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
              Bakiye {balance < 0 ? "−" : balance > 0 ? "+" : ""}{money(Math.abs(balance) / 100)}
            </span>
            {siblings.length > 0 && (
              <span className={`rounded-full px-3 py-1 text-sm font-bold ${familyBalance < 0 ? "bg-rose-600 text-white" : familyBalance > 0 ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}>
                Aile bakiyesi (kardeşlerle) {familyBalance < 0 ? "−" : familyBalance > 0 ? "+" : ""}{money(Math.abs(familyBalance) / 100)}
              </span>
            )}
            <a href={`/panel/borc-ekle?sporcu=${member.id}`} className="h-10 rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white">+ Borç Ekle</a>
            <a href={`/panel/tahsilat?sporcu=${member.id}`} className="btn-primary h-10 rounded-xl px-4">Tahsilat Gir</a>
          </div>
        </div>
        <form action={markInvoicesPaid}>
          <input type="hidden" name="back" value={back} />
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th></th><th>Tür</th><th>Açıklama</th><th>Tutar</th><th>Son gün</th><th>Durum</th><th></th></tr></thead>
              <tbody>
                {member.invoices.map((i) => (
                  <tr key={i.id}>
                    <td>{i.status === "OPEN" && <input type="checkbox" name="invoiceId" value={i.id} aria-label="Seç" />}</td>
                    <td>{i.type}</td>
                    <td>{i.description ?? "-"}</td>
                    <td className="font-medium"><InvoiceAmount invoice={i} /></td>
                    <td>{fmtDate(i.dueDate)}</td>
                    <td><InvoiceStatusBadge invoice={i} />{i.paidAt && <span className="ml-2 text-xs text-slate-500">{fmtDate(i.paidAt)}</span>}</td>
                    <td>{i.status === "OPEN" && <button formAction={cancelInvoice.bind(null, i.id)} className="text-xs text-slate-500 hover:text-accent-500">İptal</button>}</td>
                  </tr>
                ))}
                {member.invoices.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-slate-500">Kayıt yok.</td></tr>}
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

      </section>

      <section id="veliler" className="card scroll-mt-24">
        <h2 className="mb-3 text-lg font-semibold">🔑 Veli hesapları</h2>
        {member.guardians.length === 0 ? (
          <p className="mb-4 text-sm text-slate-500">Veli eklenmemiş. Veli eklenince uygulamaya girip ödeme yapabilir.</p>
        ) : (
          <ul className="mb-4 divide-y divide-slate-100 text-sm">
            {member.guardians.map((g) => (
              <li key={g.userId} className="py-2">
                <span className="font-medium">{g.user.name}</span> <span className="text-slate-500">({g.relation})</span>
                <span className="block text-slate-500">{g.user.email}{g.user.phone && ` · ${g.user.phone}`}</span>
                <ResetPasswordButton parentId={g.userId} hasPassword={Boolean(g.user.passwordHash)} />
              </li>
            ))}
          </ul>
        )}
        <GuardianForm memberId={member.id} />
      </section>
    </div>
  );
}
