import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { TcBulkForm } from "./form";

export const metadata: Metadata = { title: "Toplu TC Yükle" };

export default async function TcUploadPage() {
  await requireUser(["ADMIN"]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">🪪 Sporcu TC&apos;lerini toplu yükle</h1>
        <p className="text-slate-500">Listeyi yapıştırın, önce <b>Kontrol et</b>&apos;e basın. İsimler sistemdeki sporcularla eşleştirilir, TC&apos;nin hane kontrolü yapılır. Sorunsuz olanları <b>Kaydet</b> ile yazarsınız. TC&apos;ler faturada kullanılır.</p>
      </div>
      <TcBulkForm />
    </div>
  );
}
