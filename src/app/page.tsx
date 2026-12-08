import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, homeFor } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold text-brand-600">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="h-8 w-8" />
            Balestra Portal
          </Link>
          <Link href="/giris" className="btn-primary">Kullanıcı Girişi</Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-gradient-to-br from-brand-600 to-brand-700 text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2 md:items-center">
            <div className="space-y-4">
              <h1 className="text-4xl font-bold leading-tight">Balestra Spor Kulübü portalı</h1>
              <p className="text-lg text-white/85">
                Veliler aidat ve ödemelerini buradan takip edip kartla ödeyebilir. Kulüp ekibi üyeleri, aidatları ve
                tahsilatı tek yerden yönetir.
              </p>
              <Link href="/giris" className="inline-flex rounded-lg bg-white px-5 py-3 font-semibold text-brand-600 hover:bg-brand-50">
                Giriş yap
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Link href="/giris" className="rounded-2xl bg-white/10 p-6 ring-1 ring-white/20 transition hover:bg-white/15">
                <p className="text-sm text-white/70">Veliler için</p>
                <p className="mt-1 text-xl font-semibold">Veli girişi</p>
                <p className="mt-2 text-sm text-white/80">Borçlar, online ödeme, ödeme geçmişi.</p>
              </Link>
              <Link href="/giris" className="rounded-2xl bg-white/10 p-6 ring-1 ring-white/20 transition hover:bg-white/15">
                <p className="text-sm text-white/70">Kulüp ekibi için</p>
                <p className="mt-1 text-xl font-semibold">Yönetim paneli</p>
                <p className="mt-2 text-sm text-white/80">Üyeler, aidatlar, tahsilat takibi.</p>
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:grid-cols-3">
          {[
            ["Güvenli ödeme", "Kart ödemeleri 3D Secure ile güvenli ödeme sayfasında alınır."],
            ["Telefona ekleyin", "Giriş yaptıktan sonra tarayıcı menüsünden “Ana ekrana ekle” ile uygulama gibi kullanın."],
            ["Şifre", "Giriş bilgileriniz kulüp tarafından iletilir. Sorun yaşarsanız kulübe başvurun."],
          ].map(([t, d]) => (
            <div key={t} className="card">
              <h2 className="font-semibold text-brand-600">{t}</h2>
              <p className="mt-1 text-sm text-slate-600">{d}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Balestra Spor Kulübü
      </footer>
    </div>
  );
}
