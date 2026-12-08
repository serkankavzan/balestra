import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Veri aktarımı" };
export const maxDuration = 300;

export default async function ImportPage() {
  await requireUser(["ADMIN"]);
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">ClubON&apos;dan veri aktarımı</h1>
      <section className="card space-y-3 text-sm text-slate-600">
        <p>
          ClubON dışa aktarım dosyasını (clubon-export-….json) yükleyin. Sporcular, veliler, gruplar, şubeler ve tüm
          borç/ödeme kayıtları aktarılır.
        </p>
        <p>
          Aynı dosyayı veya daha yeni bir dosyayı tekrar yüklemek güvenlidir: mevcut kayıtlar güncellenir, kopya oluşmaz.
          Veli hesapları şifresiz açılır; şifreyi sporcu sayfasından oluşturursunuz.
        </p>
        <ImportForm />
      </section>
    </div>
  );
}
