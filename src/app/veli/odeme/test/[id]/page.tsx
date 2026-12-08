import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { paymentProviderName } from "@/lib/payments";
import { money } from "@/components/format";
import { confirmPayment } from "@/lib/payments/service";

/** Yalnızca test modunda: gerçek kart çekilmeden ödemeyi onaylar veya reddeder. */
async function decide(id: string, approve: boolean) {
  "use server";
  const user = await requireUser(["PARENT"]);
  if (paymentProviderName() !== "mock") notFound();
  await db.payment.updateMany({
    where: { id, paidById: user.id, status: "PENDING", provider: "mock" },
    data: { providerRef: approve ? "mock:approved" : "mock:declined" },
  });
  await confirmPayment(id);
  redirect(`/veli/odeme/sonuc?payment=${id}`);
}

export default async function MockCheckout({ params }: PageProps<"/veli/odeme/test/[id]">) {
  const user = await requireUser(["PARENT"]);
  if (paymentProviderName() !== "mock") notFound();
  const { id } = await params;
  const payment = await db.payment.findFirst({
    where: { id, paidById: user.id, status: "PENDING" },
    include: { invoices: { include: { member: true } } },
  });
  if (!payment) notFound();
  return (
    <div className="card mt-4 space-y-4">
      <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        Test ödeme sayfası. Gerçek kart çekilmez. Canlıda burada iyzico güvenli ödeme sayfası açılır.
      </div>
      <ul className="text-sm">
        {payment.invoices.map((i) => (
          <li key={i.id} className="flex justify-between py-1">
            <span>{i.member.firstName} · {i.description ?? i.type}</span><span>{money(i.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t pt-3 font-bold"><span>Toplam</span><span>{money(payment.amount)}</span></p>
      <div className="flex gap-2">
        <form action={decide.bind(null, payment.id, false)} className="flex-1"><button className="btn-secondary w-full">Reddet</button></form>
        <form action={decide.bind(null, payment.id, true)} className="flex-1"><button className="btn-primary w-full">Ödemeyi onayla</button></form>
      </div>
    </div>
  );
}
