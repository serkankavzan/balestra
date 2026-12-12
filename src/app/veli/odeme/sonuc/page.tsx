import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { money } from "@/components/format";
import { ClearCartOnMount } from "../../header-nav";

export default async function PaymentResult({ searchParams }: PageProps<"/veli/odeme/sonuc">) {
  const user = await requireUser(["PARENT"]);
  const { payment: id } = await searchParams;
  const payment = typeof id === "string" ? await db.payment.findFirst({ where: { id, paidById: user.id } }) : null;

  const review = payment?.status === "REVIEW";
  const ok = payment?.status === "SUCCEEDED" || review;
  const pending = payment?.status === "PENDING";
  return (
    <div className="card mt-6 space-y-3 text-center">
      <p className={`text-5xl ${ok ? "text-emerald-600" : pending ? "text-amber-500" : "text-accent-500"}`}>{ok ? "✓" : pending ? "…" : "✕"}</p>
      <h1 className="text-xl font-bold">
        {review ? "Ödemeniz alındı, kontrol ediliyor" : ok ? "Ödemeniz alındı" : pending ? "Ödemeniz işleniyor" : "Ödeme tamamlanamadı"}
      </h1>
      {payment && <p className="text-lg">{money(payment.amount)}</p>}
      {review && <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900">Ödemeniz ve siparişiniz kulüp yönetimi tarafından kontrol edilip size dönülecektir. Onaylandığında hesabınıza işlenir.</p>}
      {payment?.status === "REJECTED" && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">Bu ödeme kulüp tarafından onaylanmadı. İade için kulüple görüşün.</p>}
      {!ok && !pending && payment?.failureReason && <p className="text-sm text-slate-500">{payment.failureReason}</p>}
      {payment && <ClearCartOnMount />}
      <div className="flex flex-col gap-2">
        <Link href="/veli/market" className="btn-primary h-12 rounded-2xl">Market&apos;e Dön</Link>
        <Link href="/veli" className="btn-secondary h-12 rounded-2xl">Ana Sayfa</Link>
        {!ok && <Link href="/veli/odemeler" className="btn-secondary h-12 rounded-2xl">Ödeme Yap</Link>}
      </div>
    </div>
  );
}
