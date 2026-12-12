import { db } from "@/lib/db";

/** Yöneticinin ana ekranına bildirim düşer. Bildirim yazılamazsa asıl işlem bozulmasın diye hata yutulur. */
export async function notify(n: { clubId: string; kind: "ODEME" | "SIPARIS" | "DERS" | "WHATSAPP"; title: string; body?: string | null; link?: string | null }) {
  try {
    await db.notification.create({ data: { clubId: n.clubId, kind: n.kind, title: n.title.slice(0, 200), body: n.body?.slice(0, 1000) ?? null, link: n.link ?? null } });
  } catch (err) {
    console.error("bildirim yazılamadı", err);
  }
}

export const tl = (v: number | string | { toString(): string }) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(v.toString()));
