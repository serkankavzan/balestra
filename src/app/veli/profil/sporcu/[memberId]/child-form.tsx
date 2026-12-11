"use client";

import { useActionState } from "react";
import { updateChildInfo, type ChildInfoState } from "@/app/veli/actions";

type Values = Record<string, string>;
const FIELDS: { name: string; label: string; type?: string }[] = [
  { name: "school", label: "Okul" },
  { name: "phone", label: "Sporcunun telefonu", type: "tel" },
  { name: "email", label: "Sporcunun e-postası", type: "email" },
  { name: "address", label: "🏠 Ev adresi" },
  { name: "workAddress", label: "🏢 İş adresi" },
  { name: "motherName", label: "Anne adı soyadı" },
  { name: "motherPhone", label: "Anne telefonu", type: "tel" },
  { name: "fatherName", label: "Baba adı soyadı" },
  { name: "fatherPhone", label: "Baba telefonu", type: "tel" },
  { name: "emergencyName", label: "Acil durumda aranacak kişi" },
  { name: "emergencyRelation", label: "Yakınlığı (örn. teyze)" },
  { name: "emergencyPhone", label: "Acil durum telefonu", type: "tel" },
];

export function ChildInfoForm({ memberId, values }: { memberId: string; values: Values }) {
  const [s, action, pending] = useActionState<ChildInfoState, FormData>(updateChildInfo.bind(null, memberId), {});
  return (
    <form action={action} className="space-y-3">
      {FIELDS.map((f) => (
        <div key={f.name}>
          <label className="label">{f.label}</label>
          <input name={f.name} type={f.type ?? "text"} defaultValue={values[f.name] ?? ""} maxLength={200} className="input h-12" />
        </div>
      ))}
      {s.error && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{s.error}</p>}
      {s.ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">✓ {s.ok}</p>}
      <button disabled={pending} className="btn-primary h-14 w-full rounded-2xl text-lg">{pending ? "Kaydediliyor…" : "Kaydet"}</button>
    </form>
  );
}
