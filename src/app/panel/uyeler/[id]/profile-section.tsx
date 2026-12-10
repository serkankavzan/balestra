import { DAYS } from "@/lib/profile";
import { updateMemberProfile } from "../../actions";

type M = {
  id: string; startDate: Date; nationalId: string | null; groupId: string | null; trainingDays: number[]; licenseNo: string | null; licenseValidUntil: Date | null;
  birthDate: Date | null; memberGroup: string | null; school: string | null; phone: string | null; email: string | null;
  address: string | null; motherName: string | null; motherPhone: string | null; fatherName: string | null; fatherPhone: string | null;
  emergencyName: string | null; emergencyPhone: string | null; emergencyRelation: string | null;
};

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

function F({ label, name, value, type = "text" }: { label: string; name: string; value: string | null; type?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input className="input h-11" name={name} type={type} defaultValue={value ?? ""} />
    </div>
  );
}

export function ProfileSection({ member, groups, saved }: { member: M; groups: { id: string; name: string }[]; saved: boolean }) {
  return (
    <form id="bilgiler" action={updateMemberProfile} className="card scroll-mt-24 space-y-5">
      <input type="hidden" name="memberId" value={member.id} />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Sporcu Bilgileri</h2>
        {saved && <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-700">✓ Kaydedildi</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Grup</label>
          <select name="groupId" defaultValue={member.groupId ?? ""} className="input h-11">
            <option value="">Grup yok</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        <F label="Kategori (U10, U12…)" name="memberGroup" value={member.memberGroup} />
        <F label="Sporcunun TC kimlik no (fatura için)" name="nationalId" value={member.nationalId} />
      </div>
      <div>
        <label className="label">Antrenmana gelebildiği günler</label>
        <div className="grid grid-cols-7 gap-2">
          {DAYS.map((d) => (
            <label key={d.n} className="flex h-14 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 text-base font-semibold text-slate-600 has-checked:border-brand-600 has-checked:bg-brand-600 has-checked:text-white">
              <input type="checkbox" name="day" value={d.n} defaultChecked={member.trainingDays.includes(d.n)} className="sr-only" aria-label={d.long} />
              {d.short}
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <F label="Lisans no" name="licenseNo" value={member.licenseNo} />
        <F label="Lisans geçerlilik (vize) tarihi" name="licenseValidUntil" value={ymd(member.licenseValidUntil)} type="date" />
        <F label="Kulübe başlama tarihi" name="startDate" value={ymd(member.startDate)} type="date" />
        <F label="Doğum tarihi" name="birthDate" value={ymd(member.birthDate)} type="date" />
        <F label="Okul" name="school" value={member.school} />
        <F label="Sporcu telefonu" name="phone" value={member.phone} type="tel" />
        <F label="E-posta" name="email" value={member.email} type="email" />
        <div className="sm:col-span-2"><F label="Adres" name="address" value={member.address} /></div>
        <F label="Anne adı" name="motherName" value={member.motherName} />
        <F label="Anne telefonu" name="motherPhone" value={member.motherPhone} type="tel" />
        <F label="Baba adı" name="fatherName" value={member.fatherName} />
        <F label="Baba telefonu" name="fatherPhone" value={member.fatherPhone} type="tel" />
        <F label="Acil durumda aranacak kişi" name="emergencyName" value={member.emergencyName} />
        <F label="Acil durum telefonu" name="emergencyPhone" value={member.emergencyPhone} type="tel" />
        <F label="Yakınlığı" name="emergencyRelation" value={member.emergencyRelation} />
      </div>
      <button className="btn-primary h-14 w-full rounded-2xl text-lg">Bilgileri Kaydet</button>
    </form>
  );
}
