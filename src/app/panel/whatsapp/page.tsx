import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SubmitButton } from "@/components/submit-button";
import { Toast } from "@/components/toast";
import { normalizePhone, waConfigured, windowOpen } from "@/lib/whatsapp";
import { openChatAction, replyAction } from "./actions";
import { ListTab } from "./liste";
import { AutoRefresh, ScrollBottom } from "./auto-refresh";

export const metadata: Metadata = { title: "WhatsApp" };
// Toplu gönderim birkaç dakika sürebilir
export const maxDuration = 300;

const TZ = "Europe/Istanbul";
const hm = (d: Date) => d.toLocaleTimeString("tr-TR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dayKey = (d: Date) => d.toLocaleDateString("tr-TR", { timeZone: TZ });
function dayLabel(d: Date) {
  const k = dayKey(d);
  if (k === dayKey(new Date())) return "Bugün";
  if (k === dayKey(new Date(Date.now() - 86_400_000))) return "Dün";
  return d.toLocaleDateString("tr-TR", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
}
const listTime = (d: Date) => (dayKey(d) === dayKey(new Date()) ? hm(d) : d.toLocaleDateString("tr-TR", { timeZone: TZ, day: "2-digit", month: "2-digit" }));
const fmtPhone = (p: string) => (p.startsWith("90") && p.length === 12 ? `+90 ${p.slice(2, 5)} ${p.slice(5, 8)} ${p.slice(8, 10)} ${p.slice(10)}` : `+${p}`);
const KIND: Record<string, string> = { BORC: "Borç hatırlatma", ODEME: "Ödeme alındı", DUYURU: "Duyuru" };

/** Gönderilen mesajın tikleri: ✓ gönderildi, ✓✓ iletildi, mavi ✓✓ okundu. */
function Ticks({ status }: { status: string }) {
  if (status === "HATA") return <span className="text-red-600" title="Gönderilemedi">⚠</span>;
  const two = status === "ILETILDI" || status === "OKUNDU";
  return <span className={`text-[13px] leading-none tracking-[-4px] ${status === "OKUNDU" ? "text-[#53bdeb]" : "text-[#667781]"}`}>{two ? "✓✓" : "✓"}&nbsp;</span>;
}

function WaLogo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden fill="currentColor">
      <path d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.4.7 4.7 1.9 6.7L3 29l6.9-2.2c1.9 1 4 1.6 6.1 1.6 7 0 12.7-5.7 12.7-12.7S23 3 16 3zm0 23.1c-1.9 0-3.8-.5-5.4-1.5l-.4-.2-4.1 1.3 1.3-4-.3-.4c-1.1-1.7-1.7-3.7-1.7-5.7C5.4 9.8 10.2 5 16 5s10.6 4.8 10.6 10.6S21.8 26.1 16 26.1zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1c-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.9-1.7-2.2s0-.5.1-.6l.5-.6c.2-.2.2-.4.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.5c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z" />
    </svg>
  );
}

/**
 * WhatsApp ekranı (Serkan 2026-12-12): WhatsApp'a benzer görünüm. "Sohbetler" = velilerle yazışma (gelen/giden balonlar),
 * "Toplu gönderim" = onaylı hatırlatma / duyuru listesi. Hiçbir mesaj yönetici göndermeden gitmez.
 */
export default async function WhatsappPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const msg = typeof sp.m === "string" ? sp.m : "";
  const tab = sp.t === "liste" ? "liste" : "sohbet";
  const chat = typeof sp.c === "string" ? normalizePhone(sp.c) : null;

  const [unread, pending] = await Promise.all([
    db.whatsappMessage.count({ where: { clubId: user.clubId, direction: "IN", readAt: null } }),
    db.whatsappMessage.count({ where: { clubId: user.clubId, direction: "OUT", status: "BEKLIYOR" } }),
  ]);

  return (
    <div className="mx-auto max-w-6xl overflow-hidden rounded-2xl bg-white shadow-xl">
      {msg && <Toast ms={6000}>{msg}</Toast>}
      <header className="bg-[#008069] text-white">
        <div className="flex items-center gap-3 px-4 pt-3 sm:px-6">
          <WaLogo className="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold leading-tight">WhatsApp</h1>
            <p className="truncate text-sm text-white/80">Balestra Spor Kulübü · +90 549 561 45 35</p>
          </div>
          {!waConfigured() && <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-amber-950">Bağlantı yok</span>}
        </div>
        <nav className="mt-2 flex text-sm font-bold uppercase tracking-wide">
          {[
            { k: "sohbet", href: "/panel/whatsapp", label: "Sohbetler", n: unread },
            { k: "liste", href: "/panel/whatsapp?t=liste", label: "Toplu gönderim", n: pending },
          ].map((t) => (
            <Link key={t.k} href={t.href}
              className={`flex flex-1 items-center justify-center gap-2 border-b-4 py-3 ${tab === t.k ? "border-white text-white" : "border-transparent text-white/70"}`}>
              {t.label}
              {t.n > 0 && <span className="rounded-full bg-white px-2 text-xs text-[#008069]">{t.n}</span>}
            </Link>
          ))}
        </nav>
      </header>
      {tab === "liste" ? <ListTab /> : <Chats clubId={user.clubId} chat={chat} />}
    </div>
  );
}

async function Chats({ clubId, chat }: { clubId: string; chat: string | null }) {
  // Sohbet listesi: her numaranın son mesajı (bekleyen/geri çekilen hariç)
  const shown = { clubId, to: { not: null }, status: { notIn: ["BEKLIYOR", "GONDERILIYOR"] } };
  const recent = await db.whatsappMessage.findMany({
    where: shown,
    orderBy: { createdAt: "desc" },
    take: 3000,
    select: { to: true, text: true, kind: true, direction: true, status: true, createdAt: true, readAt: true, userId: true, contactName: true },
  });
  const convs = new Map<string, { phone: string; last: (typeof recent)[number]; unread: number; userId: string | null; contactName: string | null }>();
  for (const m of recent) {
    const c = convs.get(m.to!) ?? { phone: m.to!, last: m, unread: 0, userId: null, contactName: null };
    if (m.direction === "IN" && !m.readAt) c.unread++;
    c.userId ??= m.userId;
    c.contactName ??= m.contactName;
    convs.set(m.to!, c);
  }
  const parents = await db.user.findMany({
    where: { clubId, role: "PARENT", guardianOf: { some: { member: { status: "ACTIVE" } } } },
    select: { id: true, name: true, phone: true, guardianOf: { where: { member: { status: "ACTIVE" } }, select: { member: { select: { firstName: true } } } } },
    orderBy: { name: "asc" },
  });
  const byPhone = new Map<string, (typeof parents)[number]>();
  for (const p of parents) { const n = normalizePhone(p.phone); if (n && !byPhone.has(n)) byPhone.set(n, p); }
  const byId = new Map(parents.map((p) => [p.id, p]));
  const who = (phone: string, userId?: string | null, contactName?: string | null) => {
    const p = (userId ? byId.get(userId) : undefined) ?? byPhone.get(phone);
    return {
      name: p?.name ?? contactName ?? fmtPhone(phone),
      sub: p ? `${p.guardianOf.map((g) => g.member.firstName).join(", ")} velisi` : contactName ? `${fmtPhone(phone)} · kayıtlı veli değil` : "Kayıtlı veli değil",
    };
  };

  let thread: Awaited<ReturnType<typeof db.whatsappMessage.findMany>> = [];
  let open = false;
  if (chat) {
    thread = await db.whatsappMessage.findMany({ where: { ...shown, to: chat }, orderBy: { createdAt: "asc" }, take: 500 });
    await db.whatsappMessage.updateMany({ where: { clubId, to: chat, direction: "IN", readAt: null }, data: { readAt: new Date() } });
    open = await windowOpen(clubId, chat);
  }
  const head = chat ? who(chat, thread.find((m) => m.userId)?.userId, thread.find((m) => m.contactName)?.contactName) : null;
  const list = [...convs.values()];
  const withPhone = parents.filter((p) => normalizePhone(p.phone));

  return (
    <div className="grid h-[calc(100dvh-11rem)] min-h-[520px] md:grid-cols-[340px_1fr]">
      <AutoRefresh />
      {/* Sol: sohbet listesi */}
      <aside className={`flex min-h-0 flex-col border-r border-[#e9edef] bg-white ${chat ? "hidden md:flex" : "flex"}`}>
        <form action={openChatAction} className="flex gap-2 border-b border-[#e9edef] bg-[#f0f2f5] p-2">
          <select name="userId" required defaultValue="" className="h-10 min-w-0 flex-1 rounded-lg border-0 bg-white px-3 text-sm">
            <option value="" disabled>✏️ Yeni sohbet: veli seç…</option>
            {withPhone.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.guardianOf.map((g) => g.member.firstName).join(", ")})</option>)}
          </select>
          <SubmitButton pendingText="…" className="h-10 rounded-lg bg-[#00a884] px-3 text-sm font-bold text-white">Aç</SubmitButton>
        </form>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {list.length === 0 && <li className="p-6 text-center text-sm text-[#667781]">Henüz mesaj yok. Veliler 0549 561 45 35&apos;e yazınca burada görünür.</li>}
          {list.map((c) => {
            const w = who(c.phone, c.userId, c.contactName);
            const active = c.phone === chat;
            return (
              <li key={c.phone}>
                <Link href={`/panel/whatsapp?c=${c.phone}`} className={`flex items-center gap-3 px-3 py-3 hover:bg-[#f5f6f6] ${active ? "bg-[#f0f2f5]" : ""}`}>
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#dfe5e7] text-lg font-bold text-[#54656f]">{w.name.replace(/^\+/, "").charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1 border-b border-[#f0f2f5] pb-2">
                    <span className="flex items-baseline gap-2">
                      <b className="min-w-0 flex-1 truncate text-[#111b21]">{w.name}</b>
                      <span className={`text-xs ${c.unread ? "font-bold text-[#00a884]" : "text-[#667781]"}`}>{listTime(c.last.createdAt)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm text-[#667781]">
                        {c.last.direction === "OUT" && <Ticks status={c.last.status} />}
                        {c.last.text ?? KIND[c.last.kind] ?? ""}
                      </span>
                      {c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#00a884] px-1 text-xs font-bold text-white">{c.unread}</span>}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Sağ: sohbet */}
      {!chat || !head ? (
        <section className="hidden flex-col items-center justify-center gap-3 border-b-[6px] border-[#25d366] bg-[#f0f2f5] p-8 text-center text-[#667781] md:flex">
          <WaLogo className="h-20 w-20 text-[#25d366]" />
          <p className="text-2xl font-light text-[#41525d]">Balestra WhatsApp</p>
          <p className="max-w-sm text-sm">Soldan bir sohbet seçin ya da &quot;Yeni sohbet&quot; ile bir veliye yazın. Velilerin 0549&apos;a yazdıkları burada görünür.</p>
        </section>
      ) : (
        <section className="flex min-h-0 flex-col bg-[#efeae2]">
          <div className="flex items-center gap-3 bg-[#f0f2f5] px-3 py-2">
            <Link href="/panel/whatsapp" className="text-2xl text-[#54656f] md:hidden" aria-label="Geri">←</Link>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#dfe5e7] font-bold text-[#54656f]">{head.name.replace(/^\+/, "").charAt(0).toUpperCase()}</span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-[#111b21]">{head.name}</p>
              <p className="truncate text-xs text-[#667781]">{head.sub} · {fmtPhone(chat)}</p>
            </div>
          </div>
          <div id="wa-thread" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4 sm:px-10"
            style={{ backgroundImage: "radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1px)", backgroundSize: "18px 18px" }}>
            <ScrollBottom id="wa-thread" />
            {thread.length === 0 && <p className="mx-auto w-fit rounded-lg bg-[#ffeecd] px-3 py-1 text-center text-xs text-[#54656f]">Bu veliyle henüz yazışma yok.</p>}
            {thread.map((m, i) => {
              const newDay = i === 0 || dayKey(thread[i - 1].createdAt) !== dayKey(m.createdAt);
              const out = m.direction === "OUT";
              return (
                <div key={m.id}>
                  {newDay && <p className="mx-auto my-3 w-fit rounded-lg bg-white px-3 py-1 text-xs font-medium uppercase text-[#54656f] shadow-sm">{dayLabel(m.createdAt)}</p>}
                  <div className={`flex ${out ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] rounded-lg px-2.5 pb-1 pt-1.5 text-[14.5px] text-[#111b21] shadow-sm sm:max-w-[65%] ${out ? "rounded-tr-none bg-[#d9fdd3]" : "rounded-tl-none bg-white"}`}>
                      {out && KIND[m.kind] && <p className="text-[11px] font-semibold text-[#008069]">{KIND[m.kind]}</p>}
                      <p className="whitespace-pre-wrap break-words">{m.text ?? ""}</p>
                      {m.status === "HATA" && m.error && <p className="text-xs text-red-600">{m.error}</p>}
                      <p className="mt-0.5 text-right text-[11px] text-[#667781]">{hm(m.createdAt)} {out && <Ticks status={m.status} />}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <form action={replyAction.bind(null, chat)} className="space-y-1 bg-[#f0f2f5] px-3 py-2">
            {!open && (
              <p className="rounded-lg bg-[#ffeecd] px-3 py-1 text-xs text-[#54656f]">
                Veli son 24 saatte yazmadı: WhatsApp kuralı gereği mesajınız &quot;Merhaba (ad), … Sevgilerimizle, Balestra Spor Kulübü&quot; duyuru şablonuyla gider.
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea name="text" required rows={2} maxLength={4000} placeholder="Bir mesaj yazın"
                className="min-h-11 flex-1 resize-none rounded-lg border-0 bg-white px-3 py-2 text-[15px] focus:outline-none" />
              <SubmitButton pendingText="…" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#00a884] text-xl text-white">➤</SubmitButton>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
