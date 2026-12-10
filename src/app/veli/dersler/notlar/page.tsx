import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDay, fmtTime } from "@/lib/events";

export const metadata: Metadata = { title: "Eski Ders Notları" };

/** Velinin okuduğu ve geçmiş tüm özel ders notları (okunmamışlar Özel Ders Takip sayfasında durur). */
export default async function LessonNotes({ searchParams }: PageProps<"/veli/dersler/notlar">) {
  const user = await requireUser(["PARENT"]);
  const sp = await searchParams;
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    select: { id: true, firstName: true },
    orderBy: { firstName: "asc" },
  });
  const sel = children.find((c) => c.id === sp.sporcu);
  const now = new Date();
  const notes = await db.coachSlot.findMany({
    where: {
      memberId: { in: sel ? [sel.id] : children.map((c) => c.id) },
      status: "CONFIRMED",
      startsAt: { lt: now },
    },
    include: { coach: true },
    orderBy: { startsAt: "desc" },
    take: 300,
  });
  const unread = notes.filter((n) => n.lessonNote && !n.noteReadAt).length;

  return (
    <div className="space-y-4">
      <Link href="/veli/dersler" className="text-sm text-brand-600">← Özel Ders Takip</Link>
      <h1 className="text-xl font-bold">📒 Eski Ders Notları</h1>
      <p className="text-sm text-slate-500">Hocaların geçmiş derslerde yazdığı notlar, en yeniden eskiye. Lütfen düzenli olarak göz atın.</p>
      {unread > 0 && (
        <Link href="/veli/dersler" className="block rounded-xl bg-violet-100 p-3 text-sm font-semibold text-violet-800">
          📝 Okunmamış {unread} yeni not var, okumak için dokunun ›
        </Link>
      )}
      {children.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <Link href="/veli/dersler/notlar" className={`rounded-full px-4 py-2 text-sm font-semibold ${!sel ? "bg-violet-600 text-white" : "bg-white text-slate-700"}`}>Hepsi</Link>
          {children.map((c) => (
            <Link key={c.id} href={`/veli/dersler/notlar?sporcu=${c.id}`}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${sel?.id === c.id ? "bg-violet-600 text-white" : "bg-white text-slate-700"}`}>{c.firstName}</Link>
          ))}
        </div>
      )}
      {notes.length === 0 ? (
        <div className="card text-sm text-slate-500">Henüz geçmiş ders yok.</div>
      ) : (
        notes.map((n) => {
          const kid = children.find((c) => c.id === n.memberId);
          const isNew = n.lessonNote && !n.noteReadAt;
          return (
            <div key={n.id} className={`card space-y-1 ${n.completedAt ? "border-l-8 border-emerald-600 bg-emerald-50" : ""}`}>
              <p className="text-sm font-semibold">
                {fmtDay(n.startsAt)} · {fmtTime(n.startsAt)}{" "}
                <span className="font-normal text-slate-500">· {n.coach.name}{children.length > 1 && kid ? ` · ${kid.firstName}` : ""}</span>
                {isNew && <span className="ml-2 rounded-full bg-violet-600 px-2 py-0.5 text-xs text-white">Yeni</span>}
              </p>
              <p className={`text-xs font-semibold ${n.completedAt ? "text-emerald-700" : "text-slate-500"}`}>
                {n.completedAt ? "✓ Ders yapıldı" : "Hoca dersi henüz tamamlamadı"}
              </p>
              {n.lessonNote ? (
                <p className="whitespace-pre-line rounded-lg bg-white p-3 text-sm text-slate-800">📝 {n.lessonNote}</p>
              ) : (
                n.completedAt && <p className="text-xs text-slate-500">Hoca bu ders için not yazmadı.</p>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
