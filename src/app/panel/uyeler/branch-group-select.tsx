"use client";

import { useState } from "react";

/** Şube seçilince yalnızca o şubenin grupları listelenir. */
export function BranchGroupSelect({ branches, groups }: {
  branches: { id: string; name: string }[];
  groups: { id: string; name: string; branchId: string }[];
}) {
  const [branchId, setBranchId] = useState("");
  const list = groups.filter((g) => g.branchId === branchId);
  return (
    <>
      <div>
        <label className="label">Şube *</label>
        <select className="input" name="branchId" required value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          <option value="">Şube seçin</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Antrenman grubu</label>
        <select className="input" name="groupId" key={branchId} defaultValue="" disabled={!branchId}>
          <option value="">{branchId ? `Seçilmedi (${list.length} grup)` : "Önce şube seçin"}</option>
          {list.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </div>
    </>
  );
}
