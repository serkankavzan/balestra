import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { money } from "@/components/format";

export default async function PaymentResult({ searchParams }: PageProps<"/veli/odeme/sonuc">) {
  const user = await requireUser(["PARENT"]);
  const { payment: id } = await searchParams;
  const payment = typeof id === "string" ? await db.payment.findFirst({ where: { id, paidById: user.id } }) : null;

  const ok = payment?.status === "SUCCEEDED";
  const pending = payment?.status === "PENDING";
  return (
    <div className="card mt-6 space-y-3 text-center">
      <p className={`text-5xl ${ok ? "text-emerald-600" : pending ? "text-amber-500" : "text-accent-500"}`}>{ok ? "✓" : pending ? "…" : "✕"}</p>
      <h1 className="text-xl font-bold">
        {ok ? "Ödemeniz alındı" : pending ? "Ödemeniz işleniyor" : "Ödeme tamamlanamadı"}
      </h1>
      {payment && <p className="text-lg">{money(payment.amount)}</p>}
      {!ok && !pending && payment?.failureReason && <p className="text-sm text-slate-500">{payment.failureReason}</p>}
      <Link href="/veli/odemeler" className="btn-primary">Ödemelerime dön</Link>
    </div>
  );
}
