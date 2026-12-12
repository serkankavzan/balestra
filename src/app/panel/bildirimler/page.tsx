import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { markAllNotificationsRead, markNotificationRead } from "../actions";

export const metadata: Metadata = { title: "Bildirimler" };

const KIND: Record<string, { label: string; cls: string }> = {
  ODEME: { label: "Ödeme", cls: "bg-emerald-100 text-emerald-800" },
  SIPARIS: { label: "Sipariş", cls: "bg-amber-100 text-amber-800" },
  DERS: { label: "Özel ders", cls: "bg-violet-100 text-violet-800" },
  WHATSAPP: { label: "WhatsApp", cls: "bg-green-100 text-green-800" },
};
const when = (d: Date) => d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function NotificationsPage() {
  const user = await requireUser(STAFF_ROLES);
  const [unread, read] = await Promise.all([
    db.notification.findMany({ where: { clubId: user.clubId, readAt: null }, orderBy: { createdAt: "desc" } }),
    db.notification.findMany({ where: { clubId: user.clubId, readAt: { not: null } }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-bold">🔔 Bildirimler</h1>
        {unread.length > 0 && (
          <form action={markAllNotificationsRead}><button className="btn-secondary h-11 rounded-xl">Hepsini okudum</button></form>
        )}
      </div>
      <p className="text-sm text-slate-500">Velilerden gelen kartla ödemeler, Market siparişleri ve özel ders talepleri burada. Okuduğunuz bildirim aşağıya geçer.</p>

      <section className="space-y-2">
        <h2 className="font-semibold">Yeni ({unread.length})</h2>
        {unread.length === 0 && <p className="card text-sm text-slate-500">Yeni bildirim yok.</p>}
        {unread.map((n) => (
          <div key={n.id} className="flex flex-wrap items-start gap-3 rounded-2xl border-2 border-amber-400 bg-white p-4 shadow-sm">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KIND[n.kind]?.cls ?? "bg-slate-100"}`}>{KIND[n.kind]?.label ?? n.kind}</span>
                <span className="text-xs text-slate-500">{when(n.createdAt)}</span>
              </p>
              <p className="font-semibold">{n.title}</p>
              {n.body && <p className="text-sm text-slate-600">{n.body}</p>}
              {n.link && <Link href={n.link} className="text-sm font-semibold text-brand-600">Aç →</Link>}
            </div>
            <form action={markNotificationRead.bind(null, n.id)}>
              <button className="h-11 rounded-xl bg-brand-600 px-4 font-semibold text-white">Okudum ✓</button>
            </form>
          </div>
        ))}
      </section>

      {read.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-slate-600">Okunanlar</h2>
          <ul className="divide-y divide-slate-100 rounded-2xl bg-white">
            {read.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KIND[n.kind]?.cls ?? "bg-slate-100"}`}>{KIND[n.kind]?.label ?? n.kind}</span>
                <span className="flex-1 font-medium">{n.title}</span>
                <span className="text-xs text-slate-400">{when(n.createdAt)}</span>
                {n.body && <p className="w-full text-xs text-slate-500">{n.body}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
