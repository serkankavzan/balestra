"use client";

import { GroupName } from "@/components/group-name";

import { useActionState, useMemo, useState } from "react";
import { addAccount, resetStaffPassword, type StaffState } from "./actions";

function Created({ s }: { s: StaffState }) {
  if (!s.password) return null;
  return (
    <div className="space-y-1 rounded-xl bg-emerald-50 p-4 text-emerald-900">
      <p className="font-semibold">✓ {s.name} için giriş hazır. Bilgileri kişiye iletin (şifre bir daha gösterilmez):</p>
      <p>Adres: <b>portal.balestra.com.tr/giris</b></p>
      <p>E-posta: <b>{s.email}</b></p>
      <p>Geçici şifre: <b className="select-all font-mono text-lg">{s.password}</b></p>
      <p className="text-sm">İlk girişte kendi şifresini belirlemesi istenecek.</p>
    </div>
  );
}

const KINDS = [
  { key: "ADMIN", label: "Yönetici", hint: "Her şeyi görür ve yönetir" },
  { key: "TRAINER", label: "Antrenör", hint: "Kendi şubesi: yoklama, özel ders…" },
  { key: "PARENT", label: "Veli", hint: "Sporcusunun portalı" },
] as const;

type M = { id: string; name: string; group: string };
const norm = (t: string) => t.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "");

type NewKid = { firstName: string; lastName: string; branchId: string; groupId: string; fee: string; birthDate: string; startDate: string };
const emptyKid = (branchId = ""): NewKid => ({ firstName: "", lastName: "", branchId, groupId: "", fee: "", birthDate: "", startDate: "" });

export function AccountForm({ branches, members, groups }: {
  branches: { id: string; name: string; fee: string }[];
  members: M[];
  groups: { id: string; name: string; branchId: string }[];
}) {
  const [kids, setKids] = useState<NewKid[]>([]);
  const setKid = (i: number, patch: Partial<NewKid>) => setKids((k) => k.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const [kind, setKind] = useState<(typeof KINDS)[number]["key"]>("PARENT");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [s, action, pending] = useActionState<StaffState, FormData>(async (p, f) => {
    const r = await addAccount(p, f);
    if (r.password) { setPicked(new Set()); setQ(""); setKids([]); }
    return r;
  }, {});
  const shown = useMemo(() => {
    const w = norm(q).split(/\s+/).filter(Boolean);
    if (!w.length) return members.filter((m) => picked.has(m.id));
    return members.filter((m) => picked.has(m.id) || w.every((x) => norm(`${m.name} ${m.group}`).includes(x))).slice(0, 40);
  }, [q, members, picked]);
  const toggle = (id: string) => setPicked((old) => { const n = new Set(old); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="memberIds" value={[...picked].join(",")} />
      <input type="hidden" name="newMembers" value={kind === "PARENT" ? JSON.stringify(kids) : "[]"} />
      <div className="grid grid-cols-3 gap-2">
        {KINDS.map((k) => (
          <button key={k.key} type="button" onClick={() => setKind(k.key)}
            className={`rounded-2xl p-3 text-left ${kind === k.key ? "bg-violet-600 text-white" : "bg-white ring-1 ring-slate-200"}`}>
            <b className="block text-lg">{k.label}</b><span className="text-xs opacity-80">{k.hint}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label">Ad soyad *</label><input name="name" required className="input h-12" key={`n-${s.password ?? ""}`} /></div>
        <div><label className="label">E-posta *</label><input name="email" type="email" required className="input h-12" key={`e-${s.password ?? ""}`} /></div>
        <div><label className="label">Telefon</label><input name="phone" type="tel" className="input h-12" key={`p-${s.password ?? ""}`} /></div>
      </div>
      {kind === "TRAINER" && (
        <div>
          <label className="label">Şube *</label>
          <div className="grid grid-cols-3 gap-2">
            {branches.map((b) => (
              <label key={b.id} className="flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 text-sm font-semibold has-checked:border-violet-600 has-checked:bg-violet-600 has-checked:text-white">
                <input type="radio" name="branchId" value={b.id} required className="sr-only" />{b.name}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-500">Antrenör Hocalar listesine de eklenir; fotoğraf ve rengini oradan ayarlarsınız.</p>
        </div>
      )}
      {kind === "PARENT" && (
        <div className="space-y-2">
          <label className="label">Sistemde kayıtlı sporcusu varsa seçin (birden fazla olabilir)</label>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sporcu adı yazın" className="input h-12" />
          <div className="grid gap-2 sm:grid-cols-2">
            {shown.map((m) => (
              <button key={m.id} type="button" onClick={() => toggle(m.id)}
                className={`rounded-xl border-2 px-3 py-2 text-left ${picked.has(m.id) ? "border-violet-600 bg-violet-50" : "border-slate-200 bg-white"}`}>
                <b>{picked.has(m.id) ? "✓ " : ""}{m.name}</b> <span className="text-xs text-slate-500">{m.group}</span>
              </button>
            ))}
          </div>
          <p className="pt-2 text-sm font-semibold text-slate-700">Sporcu sistemde yoksa yeni tanımlayın (kardeşleri ayrı ayrı ekleyin):</p>
          {kids.map((k, i) => (
            <div key={i} className="space-y-2 rounded-2xl border-2 border-violet-200 bg-violet-50/50 p-3">
              <div className="flex items-center justify-between">
                <b className="text-violet-800">Yeni sporcu {kids.length > 1 ? i + 1 : ""}</b>
                <button type="button" onClick={() => setKids((x) => x.filter((_, j) => j !== i))} className="text-sm text-slate-500 underline">Kaldır</button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div><label className="label">Ad *</label><input value={k.firstName} onChange={(e) => setKid(i, { firstName: e.target.value })} required className="input h-11" /></div>
                <div><label className="label">Soyad *</label><input value={k.lastName} onChange={(e) => setKid(i, { lastName: e.target.value })} required className="input h-11" /></div>
                <div><label className="label">Doğum tarihi</label><input type="date" value={k.birthDate} onChange={(e) => setKid(i, { birthDate: e.target.value })} className="input h-11" /></div>
                <div><label className="label">Kulübe başlama tarihi (boşsa bugün)</label><input type="date" value={k.startDate} onChange={(e) => setKid(i, { startDate: e.target.value })} className="input h-11" /></div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {branches.map((b) => (
                  <button key={b.id} type="button" onClick={() => setKid(i, { branchId: b.id, groupId: "", fee: k.fee || b.fee })}
                    className={`h-11 rounded-xl border-2 text-sm font-semibold ${k.branchId === b.id ? "border-violet-600 bg-violet-600 text-white" : "border-slate-200 bg-white"}`}>{b.name}</button>
                ))}
              </div>
              {k.branchId && (
                <div className="flex flex-wrap gap-2">
                  {groups.filter((g) => g.branchId === k.branchId).map((g) => (
                    <button key={g.id} type="button" onClick={() => setKid(i, { groupId: g.id })}
                      className={`min-h-10 rounded-xl border-2 px-3 py-1 text-sm font-semibold ${k.groupId === g.id ? "border-violet-600 bg-violet-600 text-white" : "border-slate-200 bg-white"}`}><GroupName name={g.name} cityClass="text-xs font-normal opacity-80" /></button>
                  ))}
                </div>
              )}
              <div className="sm:w-1/2">
                <label className="label">Aylık aidat (TL) · kardeş indirimi varsa indirimli tutarı yazın</label>
                <input value={k.fee} onChange={(e) => setKid(i, { fee: e.target.value })} inputMode="decimal" placeholder="örn. 13.500" className="input h-11" />
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setKids((x) => [...x, emptyKid(x[0]?.branchId ?? "")].map((kk, j, arr) => (j === arr.length - 1 && kk.branchId ? { ...kk, fee: branches.find((b) => b.id === kk.branchId)?.fee ?? "" } : kk)))}
            className="h-12 w-full rounded-xl border-2 border-dashed border-violet-400 font-semibold text-violet-700">
            + {kids.length ? "Kardeş ekle" : "Yeni sporcu tanımla"}
          </button>
        </div>
      )}
      {s.error && <p className="text-sm font-medium text-red-700">{s.error}</p>}
      <Created s={s} />
      <button disabled={pending} className="btn-primary h-14 w-full rounded-2xl text-lg">
        {pending ? "Açılıyor…" : `${KINDS.find((k) => k.key === kind)!.label} Hesabı Aç`}
      </button>
    </form>
  );
}

export function ResetButton({ userId }: { userId: string }) {
  const [s, action, pending] = useActionState<StaffState>(resetStaffPassword.bind(null, userId), {});
  return s.password ? <Created s={s} /> : (
    <form action={action}><button disabled={pending} className="rounded-lg bg-white px-3 py-2 text-sm font-semibold ring-1 ring-slate-300">Yeni geçici şifre</button></form>
  );
}
