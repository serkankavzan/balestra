import { DAYS } from "@/lib/profile";
import { updateMemberProfile } from "../../actions";
import { ClearField } from "./clear-field";

type M = {
  id: string; firstName: string; lastName: string; startDate: Date; nationalId: string | null; groupId: string | null; trainingDays: number[]; licenseNo: string | null; licenseValidUntil: Date | null;
  birthDate: Date | null; memberGroup: string | null; school: string | null; phone: string | null; email: string | null;
  address: string | null; workAddress: string | null; motherName: string | null; motherPhone: string | null; fatherName: string | null; fatherPhone: string | null;
  emergencyName: string | null; emergencyPhone: string | null; emergencyRelation: string | null;
};

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

const F = ClearField;

export function ProfileSection({ member, groups, saved }: { member: M; groups: { id: string; name: string }[]; saved: boolean }) {
  return (
    <form action={updateMemberProfile} className="space-y-4">
      <input type="hidden" name="memberId" value={member.id} />
      {saved && <div className="rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-700 w-fit">✓ Kaydedildi</div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="Adı" name="firstName" value={member.firstName} required />
        <F label="Soyadı" name="lastName" value={member.lastName} required />
        <div>
          <label className="label">Grup</label>
          <select name="groupId" defaultValue={member.groupId ?? ""} className="input h-9 text-sm">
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
            <label key={d.n} className="flex h-9 cursor-pointer items-center justify-center rounded-lg border-2 border-slate-200 text-sm font-semibold text-slate-600 has-checked:border-brand-600 has-checked:bg-brand-600 has-checked:text-white">
              <input type="checkbox" name="day" value={d.n} defaultChecked={member.trainingDays.includes(d.n)} className="sr-only" aria-label={d.long} />
              {d.short}
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="Lisans no" name="licenseNo" value={member.licenseNo} />
        <F label="Lisans geçerlilik (vize) tarihi" name="licenseValidUntil" value={ymd(member.licenseValidUntil)} type="date" />
        <F label="Kulübe başlama tarihi" name="startDate" value={ymd(member.startDate)} type="date" />
        <F label="Doğum tarihi" name="birthDate" value={ymd(member.birthDate)} type="date" />
        <F label="Okul" name="school" value={member.school} />
        <F label="Sporcu telefonu" name="phone" value={member.phone} type="tel" />
        <F label="E-posta" name="email" value={member.email} type="email" />
        <div className="sm:col-span-2"><F label="🏠 Ev adresi" name="address" value={member.address} /></div>
        <div className="sm:col-span-2"><F label="🏢 İş adresi" name="workAddress" value={member.workAddress} /></div>
        <F label="Anne adı" name="motherName" value={member.motherName} />
        <F label="Anne telefonu" name="motherPhone" value={member.motherPhone} type="tel" />
        <F label="Baba adı" name="fatherName" value={member.fatherName} />
        <F label="Baba telefonu" name="fatherPhone" value={member.fatherPhone} type="tel" />
        <F label="Acil durumda aranacak kişi" name="emergencyName" value={member.emergencyName} />
        <F label="Acil durum telefonu" name="emergencyPhone" value={member.emergencyPhone} type="tel" />
        <F label="Yakınlığı" name="emergencyRelation" value={member.emergencyRelation} />
      </div>
      <p className="text-xs text-slate-600">Bir bilgiyi silmek için yanındaki ✕ ile temizleyip <b>Kaydet</b>&apos;e basın.</p>
      <button className="btn-primary h-11 w-full rounded-xl text-base">💾 Kaydet</button>
    </form>
  );
}
