import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { CLUB_TEMPLATES, PARENT_DOCS } from "@/lib/profile";
import { fmtDate } from "@/components/format";
import { TemplateUpload } from "./upload";
import { deleteClubTemplate } from "./actions";

export const metadata: Metadata = { title: "Veli Belgeleri" };

export default async function ClubDocsPage() {
  const user = await requireUser(STAFF_ROLES);
  const docs = await db.clubDocument.findMany({ where: { clubId: user.clubId }, select: { kind: true, fileName: true, size: true, updatedAt: true } });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Veli Belgeleri</h1>
        <p className="text-slate-500">Velilerin Profil › Belgeler bölümünden indireceği boş formlar.</p>
      </div>
      {CLUB_TEMPLATES.map((t) => {
        const d = docs.find((x) => x.kind === t.key);
        return (
          <section key={t.key} className="card space-y-3">
            <h2 className="text-lg font-semibold">📄 {t.label}</h2>
            <p className="text-sm text-slate-500">{t.hint}</p>
            {d ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-emerald-50 p-3 text-sm">
                <span className="flex-1 font-medium text-emerald-900">✓ {d.fileName} · {Math.ceil(d.size / 1024)} KB · {fmtDate(d.updatedAt)}</span>
                <a href={`/api/kulup-belge/${t.key}`} target="_blank" className="rounded-lg bg-white px-3 py-2 font-semibold text-brand-700 ring-1 ring-slate-200">Aç</a>
                <form action={deleteClubTemplate.bind(null, t.key)}><button className="rounded-lg px-3 py-2 text-slate-500 ring-1 ring-slate-200">Kaldır</button></form>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sky-50 p-3 text-sm">
                <span className="flex-1 text-sky-900">Hazır form kullanılıyor: EK-3/D Veli İzni Belgesi (18 yaşından küçükler, Word). İsterseniz kendi dosyanızla değiştirin.</span>
                <a href={`/api/kulup-belge/${t.key}?indir=1`} className="rounded-lg bg-white px-3 py-2 font-semibold text-brand-700 ring-1 ring-slate-200">İndir</a>
              </div>
            )}
            <TemplateUpload kind={t.key} has={!!d} />
          </section>
        );
      })}
      <section className="card space-y-2">
        <h2 className="text-lg font-semibold">📎 Velinin yüklemesi istenen belgeler</h2>
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {PARENT_DOCS.map((d) => <li key={d.key}>• {d.label} <span className="text-slate-400">({d.hint})</span></li>)}
        </ul>
        <p className="text-xs text-slate-500">Her sporcunun sayfasında hangilerinin yüklendiği ✓ / ✕ olarak görünür.</p>
      </section>
    </div>
  );
}
