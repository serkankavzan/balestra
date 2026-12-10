import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/components/format";
import { remaining } from "@/lib/lessons";
import { fmtDay, fmtTime } from "@/lib/events";
import { Booking } from "./booking";

export const metadata: Metadata = { title: "Özel Ders Takip" };

export default async function ParentLessons({ searchParams }: PageProps<"/veli/dersler">) {
  const user = await requireUser(["PARENT"]);
  const sp = await searchParams;
  const now = new Date();
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      lessonPackages: {
        include: { uses: { orderBy: { date: "desc" } } },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { firstName: "asc" },
  });
  const notes = await db.coachSlot.findMany({
    where: { memberId: { in: children.map((c) => c.id) }, status: "CONFIRMED", startsAt: { lt: now } },
    include: { coach: true },
    orderBy: { startsAt: "desc" },
    take: 30,
  });
  const invoiceIds = children.flatMap((c) => c.lessonPackages.map((p) => p.invoiceId).filter((x): x is string => !!x));
  const paid = new Set(
    (await db.invoice.findMany({ where: { id: { in: invoiceIds }, status: "PAID" }, select: { id: true } })).map((i) => i.id),
  );

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Özel Ders Takip</h1>
      <Booking clubId={user.clubId} sp={sp} now={now}
        kids={children.map((c) => ({ id: c.id, firstName: c.firstName, branchId: c.branchId, left: c.lessonPackages.reduce((n, p) => n + remaining(p), 0) }))} />
      {notes.length > 0 && (
        <section className="space-y-2">
          <h2 className="pt-2 text-lg font-semibold">Yapılan Dersler ve Hoca Notları</h2>
          {notes.map((n) => {
            const kid = children.find((c) => c.id === n.memberId);
            return (
              <div key={n.id} className={`card space-y-1 ${n.completedAt ? "border-l-8 border-emerald-600 bg-emerald-50" : ""}`}>
                <p className="text-sm font-semibold">{fmtDay(n.startsAt)} · {fmtTime(n.startsAt)} <span className="font-normal text-slate-500">· {n.coach.name}{children.length > 1 && kid ? ` · ${kid.firstName}` : ""}</span></p>
                <p className={`text-xs font-semibold ${n.completedAt ? "text-emerald-700" : "text-slate-500"}`}>{n.completedAt ? "✓ Ders yapıldı" : "Hoca dersi henüz tamamlamadı"}</p>
                {n.lessonNote ? (
                  <p className="whitespace-pre-line rounded-lg bg-violet-50 p-3 text-sm text-slate-800">📝 <b>Ders Hakkında:</b> {n.lessonNote}</p>
                ) : (
                  n.completedAt && <p className="text-xs text-slate-500">Hoca henüz not yazmadı.</p>
                )}
              </div>
            );
          })}
        </section>
      )}
      <h2 className="pt-2 text-lg font-semibold">Paketlerim</h2>
      {children.map((c) => (
        <section key={c.id} className="space-y-3">
          <h2 className="font-semibold text-slate-700">{c.firstName} {c.lastName}</h2>
          {c.lessonPackages.length === 0 ? (
            <div className="card text-sm text-slate-500">
              Henüz özel ders paketi yok.{" "}
              <Link href="/veli/market" className="font-medium text-brand-700">Market’ten paket alabilirsiniz ›</Link>
            </div>
          ) : (
            c.lessonPackages.map((p) => {
              const left = remaining(p);
              const pct = Math.round((p.uses.length / p.total) * 100);
              return (
                <div key={p.id} className="card space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        {fmtDate(p.createdAt)} · {!p.invoiceId || paid.has(p.invoiceId) ? "Ödendi" : "Ödeme bekleniyor"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-bold text-violet-700">{left}</p>
                      <p className="text-xs text-slate-500">kalan ders</p>
                    </div>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-violet-600" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-sm text-slate-600">{p.uses.length} / {p.total} ders yapıldı</p>
                  {p.uses.length > 0 && (
                    <ul className="divide-y divide-slate-100 text-sm">
                      {p.uses.map((u, i) => (
                        <li key={u.id} className="flex justify-between py-2">
                          <span>{p.uses.length - i}. ders{u.note ? ` · ${u.note}` : ""}</span>
                          <span className="text-slate-500">{fmtDate(u.date)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </section>
      ))}
    </div>
  );
}
