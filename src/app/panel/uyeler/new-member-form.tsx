"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createMember, type NewMemberState } from "../actions";
import { BranchGroupSelect } from "./branch-group-select";
import { SubmitButton } from "@/components/submit-button";

const LOGIN_URL = "https://portal.balestra.com.tr/giris";
const tl = (v: string) => `${Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} TL`;

export function NewMemberForm({ branches, groups, isAdmin }: {
  isAdmin: boolean;
  branches: { id: string; name: string }[];
  groups: { id: string; name: string; branchId: string }[];
}) {
  const [state, action] = useActionState<NewMemberState, FormData>(createMember, {});
  const [formKey, setFormKey] = useState(0);
  const [closed, setClosed] = useState<string | null>(null);
  const done = state.done && state.done.memberId !== closed ? state.done : null;

  return (
    <section id="yeni-uye" className="card scroll-mt-24 border-2 border-emerald-300">
      <h2 className="mb-4 text-lg font-semibold">➕ Yeni Üye Ekle</h2>
      <form key={formKey} action={action} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><label className="label">Ad *</label><input className="input" name="firstName" required /></div>
          <div><label className="label">Soyad *</label><input className="input" name="lastName" required /></div>
          <div><label className="label">Doğum tarihi</label><input className="input" name="birthDate" type="date" /></div>
          <div><label className="label">Sporcu TC kimlik no</label><input className="input" name="nationalId" inputMode="numeric" maxLength={11} placeholder="Fatura için" /></div>
          <div><label className="label">Sporcu telefonu</label><input className="input" name="phone" type="tel" /></div>
          <BranchGroupSelect branches={branches} groups={groups} />
          <div><label className="label">Kulübe başlama tarihi *</label><input className="input" name="startDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></div>
          {isAdmin && <div>
            <label className="label">🔒 Anlaşılan aylık aidat (TL)</label>
            <input className="input font-semibold" name="monthlyFee" inputMode="decimal" placeholder="ör. 3.500" />
            <p className="mt-1 text-xs text-slate-500">Yalnızca yönetici görür. Boşsa grubun aidatı uygulanır.</p>
          </div>}
        </div>
        <div className="rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
          <p className="mb-2 text-sm font-semibold text-sky-900">👤 Veli bilgileri (e-posta yazılırsa veli hesabı açılır, geçici şifre verilir)</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className="label">Veli adı soyadı</label><input className="input" name="parentName" /></div>
            <div><label className="label">Veli e-posta</label><input className="input" name="parentEmail" type="email" autoComplete="off" /></div>
            <div><label className="label">Veli telefonu</label><input className="input" name="parentPhone" type="tel" /></div>
          </div>
        </div>
        {state.error && <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>}
        <SubmitButton pendingText="Kaydediliyor…" className="btn-primary h-12 w-full text-base sm:w-64">Üyeyi kaydet</SubmitButton>
      </form>

      {done && <DoneDialog done={done} onClose={() => { setClosed(done.memberId); setFormKey((k) => k + 1); }} />}
    </section>
  );
}

function DoneDialog({ done, onClose }: { done: NonNullable<NewMemberState["done"]>; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const p = done.parent;
  const text = p
    ? `Merhaba ${p.name},\n\nBalestra Spor veli hesabınız açıldı.\n\nGiriş adresi: ${LOGIN_URL}\nKullanıcı adı: ${p.email}\n${p.password ? `Geçici şifre: ${p.password}\n\nİlk girişte kendi şifrenizi belirlemeniz istenecek.` : "Mevcut şifrenizle giriş yapabilirsiniz."}\n\nSporcu: ${done.memberName}\n\nBalestra Spor Kulübü`
    : "";
  const mailto = p ? `mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent("Balestra Spor veli hesabınız")}&body=${encodeURIComponent(text)}` : "";
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl">
        <div>
          <p className="text-lg font-bold text-emerald-700">✓ Üye kaydedildi</p>
          <p className="text-slate-700"><b>{done.memberName}</b>{done.fee && <> · aylık aidat <b>{tl(done.fee)}</b></>}</p>
        </div>
        {p ? (
          <div className="space-y-3">
            <div className="space-y-1 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
              <p className="font-semibold text-slate-800">Veli girişi · {p.name}</p>
              <p>Adres: <b>{LOGIN_URL.replace("https://", "")}</b></p>
              <p>Kullanıcı adı: <b className="break-all">{p.email}</b></p>
              {p.password ? (
                <p>Geçici şifre: <b className="rounded bg-amber-100 px-2 py-0.5 font-mono text-base tracking-wider">{p.password}</b></p>
              ) : (
                <p className="text-slate-600">Bu veli zaten kayıtlı; sporcu hesabına eklendi, mevcut şifresiyle girer.</p>
              )}
            </div>
            {done.mail?.sent ? (
              <p className="rounded-lg bg-emerald-50 p-2 text-sm font-semibold text-emerald-800">✉️ Giriş bilgileri veliye e-postayla gönderildi.</p>
            ) : (
              <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">E-posta otomatik gönderilemedi ({done.mail?.reason ?? "servis yok"}). Kopyalayıp iletin ya da aşağıdan mail açın.</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={copy} className="h-12 rounded-xl bg-slate-800 font-semibold text-white">{copied ? "✓ Kopyalandı" : "📋 Kopyala"}</button>
              <a href={mailto} className="flex h-12 items-center justify-center rounded-xl bg-sky-600 font-semibold text-white">{done.mail?.sent ? "✉️ Tekrar mail aç" : "✉️ Veliye mail at"}</a>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Veli e-postası girilmedi; veli hesabını sonra üye sayfasından açabilirsiniz.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/panel/uyeler/${done.memberId}`} className="flex h-11 items-center justify-center rounded-xl font-semibold text-slate-700 ring-1 ring-slate-300">Üye sayfası ›</Link>
          <button type="button" onClick={onClose} className="h-11 rounded-xl bg-emerald-600 font-semibold text-white">Tamam</button>
        </div>
      </div>
    </div>
  );
}
