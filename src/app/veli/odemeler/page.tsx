import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isOverdue, toKurus } from "@/lib/billing";
import { fmtDate } from "@/components/format";
import Link from "next/link";
import { PayForm } from "./pay-form";

export const metadata: Metadata = { title: "Ödeme Yap" };
const fmtTL = (a: { toString(): string }) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(a.toString()));

export default async function ParentHome() {
  const user = await requireUser(["PARENT"]);
  const now = new Date();
  // Bu ayın sonuna kadar vadesi gelenler ödenebilir; ileri tarihliler ayrıca sayılır
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      group: true,
      branch: true,
      invoices: { where: { status: { in: ["OPEN", "PENDING"] } }, include: { payment: { select: { status: true } } }, orderBy: { dueDate: "asc" } },
    },
    orderBy: { firstName: "asc" },
  });
  const today = new Date();
  // Yönetici onayı bekleyenler (kartla ödenmiş ya da Market siparişi): ödenemez, "kontrol ediliyor" görünür
  const waiting = children.flatMap((c) => c.invoices.filter((i) => i.status === "PENDING" || i.payment?.status === "REVIEW").map((i) => ({ ...i, child: c.firstName })));
  for (const c of children) c.invoices = c.invoices.filter((i) => i.status === "OPEN" && i.payment?.status !== "REVIEW");
  const upcoming = children.flatMap((c) => c.invoices.filter((i) => i.dueDate > monthEnd));
  const items = children.flatMap((c) =>
    c.invoices.filter((i) => i.dueDate <= monthEnd).map((i) => ({
      id: i.id,
      child: `${c.firstName} ${c.lastName}`,
      label: i.description ?? i.type,
      amount: toKurus(i.amount) - toKurus(i.paidPart),
      dueDate: fmtDate(i.dueDate),
      overdue: isOverdue(i, today),
    })),
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Ödeme Yap</h1>
        <p className="text-sm text-slate-500">
          {children.map((c) => `${c.firstName} (${c.group?.name ?? c.branch.name})`).join(", ") || "Hesabınıza bağlı sporcu yok."}
        </p>
      </div>
      {waiting.length > 0 && (
        <div className="space-y-1 rounded-2xl bg-violet-50 p-3 text-sm text-violet-900 ring-1 ring-violet-200">
          <p className="font-semibold">⏳ Kontrol edilip size dönülecek</p>
          {waiting.map((i) => (
            <p key={i.id} className="text-xs">{i.child}: {i.description ?? i.type} · {fmtTL(i.amount)}{i.payment?.status === "REVIEW" ? " · ödemeniz alındı" : ""}</p>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <div className="card text-center">
          <p className="text-3xl">✓</p>
          <p className="font-semibold">Ödenmemiş borcunuz yok</p>
          <p className="text-sm text-slate-500">Yeni aidatlar oluştuğunda burada görünecek.</p>
        </div>
      ) : (
        <PayForm items={items} />
      )}
      {upcoming.length > 0 && (
        <p className="text-center text-xs text-slate-500">
          İleri tarihli {upcoming.length} ödeme var; vadesi geldiği ay burada görünecek.
        </p>
      )}
      <Link href="/veli/gecmis" className="block rounded-xl border border-slate-200 bg-white p-4 text-center font-medium text-brand-700">
        Geçmiş ödemelerim ›
      </Link>
    </div>
  );
}
