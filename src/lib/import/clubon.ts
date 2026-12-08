/**
 * ClubON dışa aktarım dosyasını (JSON) Balestra kayıtlarına çeviren saf fonksiyonlar.
 * Veritabanına dokunmaz; scripts/import-clubon.ts bunları kullanır.
 */
import { fromKurus, periodLabel, periodOf, toKurus } from "@/lib/billing";

export type ClubOnMember = {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  membership_status: string;
  start_date: string | null;
  end_date: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  emergency_relation: string | null;
  created_at: string;
  sport: string | null;
  training_group: string | null;
  branch: string | null;
  member_group: string | null;
  national_id_number: string | null;
  address: string | null;
  mother_name: string | null;
  father_name: string | null;
  mother_phone: string | null;
  father_phone: string | null;
  school_name: string | null;
};

export type ClubOnPayment = {
  id: string;
  memberId: { id: string } | string;
  totalAmount: number;
  amount: number;
  currency: string;
  status: "paid" | "pending" | "overdue" | "cancelled" | string;
  dueDate: string;
  paidDate: string | null;
  paymentType: string | null;
  paymentMethod: string | null;
  notes: string | null;
  updatedAt: string;
};

export type ClubOnExport = {
  exportedAt: string;
  members: { data: ClubOnMember[] };
  payments: ClubOnPayment[];
  branches?: string[];
  trainingGroups?: string[];
};

const clean = (v: string | null | undefined) => {
  const t = v?.trim();
  return t ? t : null;
};
const day = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null);
const upperTR = (v: string) => v.trim().toLocaleUpperCase("tr-TR");
const titleTR = (v: string) =>
  v.toLocaleLowerCase("tr-TR").replace(/(^|\s)\S/g, (c) => c.toLocaleUpperCase("tr-TR"));

export function branchCity(branch: string) {
  return titleTR(branch.trim().split(/\s+/)[0] ?? branch);
}

/** Kulübün 3 şubesi. ClubON'daki eski/ek şube adları bunlara bağlanır. */
export const CLUB_BRANCHES = ["İstanbul Beylikdüzü", "Ankara ODTÜ", "İzmir Bayraklı"] as const;

export function normalizeBranch(name: string): string {
  const city = upperTR(name).split(/\s+/)[0];
  if (city === "İSTANBUL") return "İstanbul Beylikdüzü";
  if (city === "ANKARA") return "Ankara ODTÜ";
  if (city === "İZMİR") return "İzmir Bayraklı";
  return name;
}

export function memberStatus(s: string): "ACTIVE" | "PASSIVE" {
  return s === "active" ? "ACTIVE" : "PASSIVE";
}

export function mapMember(m: ClubOnMember) {
  return {
    externalId: m.id,
    firstName: upperTR(m.first_name),
    lastName: upperTR(m.last_name),
    birthDate: day(m.date_of_birth),
    phone: clean(m.phone),
    email: clean(m.email)?.toLowerCase() ?? null,
    nationalId: clean(m.national_id_number),
    address: clean(m.address),
    school: clean(m.school_name),
    sport: clean(m.sport),
    memberGroup: clean(m.member_group),
    motherName: clean(m.mother_name),
    motherPhone: clean(m.mother_phone),
    fatherName: clean(m.father_name),
    fatherPhone: clean(m.father_phone),
    emergencyName: clean(m.emergency_name),
    emergencyPhone: clean(m.emergency_phone),
    emergencyRelation: clean(m.emergency_relation),
    status: memberStatus(m.membership_status),
    startDate: day(m.start_date) ?? day(m.created_at)!,
    endDate: day(m.end_date),
    branch: normalizeBranch(clean(m.branch) ?? "BELİRTİLMEMİŞ"),
    group: clean(m.training_group),
  };
}

export type ParentPlan = {
  email: string;
  name: string;
  phone: string | null;
  members: { externalId: string; relation: string }[];
};

/**
 * Veli hesaplarını üye e-postalarına göre gruplar. Kardeşler aynı e-postayı paylaşıyorsa tek veli olur.
 */
export function planParents(members: ClubOnMember[]): { parents: ParentPlan[]; withoutEmail: number } {
  const byEmail = new Map<string, ParentPlan>();
  let withoutEmail = 0;
  for (const m of members) {
    const email = clean(m.email)?.toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      withoutEmail++;
      continue;
    }
    const mother = clean(m.mother_name);
    const father = clean(m.father_name);
    const relation = mother ? "Anne" : father ? "Baba" : "Veli";
    const existing = byEmail.get(email);
    if (existing) {
      existing.members.push({ externalId: m.id, relation });
      continue;
    }
    byEmail.set(email, {
      email,
      name: mother ?? father ?? `${titleTR(m.last_name)} Ailesi`,
      phone: clean(m.mother_phone) ?? clean(m.father_phone) ?? clean(m.phone),
      members: [{ externalId: m.id, relation }],
    });
  }
  return { parents: [...byEmail.values()], withoutEmail };
}

const KNOWN_TYPES = new Set(["AİDAT", "MALZEME", "MÜSABAKA", "KANTİN"]);

export function invoiceType(paymentType: string | null) {
  const t = paymentType ? upperTR(paymentType) : "DİĞER";
  if (KNOWN_TYPES.has(t)) return t;
  if (/private lesson|özel ders/i.test(paymentType ?? "")) return "ÖZEL DERS";
  return t;
}

export function mapPayment(p: ClubOnPayment, groups: Set<string>) {
  const memberExternalId = typeof p.memberId === "string" ? p.memberId : p.memberId.id;
  const type = invoiceType(p.paymentType);
  /** Aidat veya grup ücreti (ör. "ANK GRUP-4", "İZMİR PERFORMANS") */
  const isDues = type === "AİDAT" || groups.has(type) || /GRUP|PERFORMANS|ALTYAPI|BAŞLANGIÇ|MİNİKLER|YETİŞKİN|GÜN/.test(type);
  const due = day(p.dueDate)!;
  const period = periodOf(due);
  const original = clean(p.paymentType);
  const label = type === "AİDAT" ? `${periodLabel(period)} aidatı` : `${original ?? type} · ${periodLabel(period)}`;
  const status = p.status === "paid" ? "PAID" : p.status === "cancelled" ? "CANCELLED" : "OPEN";
  const method = p.paymentMethod === "cash" ? "CASH" : p.paymentMethod === "card" ? "CARD" : "TRANSFER";
  return {
    externalId: p.id,
    memberExternalId,
    type,
    isDues,
    period: isDues ? period : null,
    description: clean(p.notes) ? `${label} · ${clean(p.notes)}` : label,
    amount: fromKurus(toKurus(p.totalAmount ?? p.amount)),
    dueDate: due,
    status: status as "PAID" | "CANCELLED" | "OPEN",
    paidAt: status === "PAID" ? (day(p.paidDate) ?? new Date(p.updatedAt)) : null,
    method: method as "CASH" | "CARD" | "TRANSFER",
  };
}

/** Her grubun aylık aidatını, o gruptaki üyelerin en sık ödediği aidat tutarından tahmin eder. */
export function inferGroupFees(
  members: ReturnType<typeof mapMember>[],
  invoices: ReturnType<typeof mapPayment>[],
): Map<string, string> {
  const groupOf = new Map(members.map((m) => [m.externalId, m.group]));
  const counts = new Map<string, Map<string, number>>();
  for (const i of invoices) {
    if (!i.isDues || i.status === "CANCELLED") continue;
    const g = groupOf.get(i.memberExternalId);
    if (!g) continue;
    const c = counts.get(g) ?? new Map<string, number>();
    c.set(i.amount, (c.get(i.amount) ?? 0) + 1);
    counts.set(g, c);
  }
  const fees = new Map<string, string>();
  for (const [g, c] of counts) {
    const best = [...c.entries()].sort((a, b) => b[1] - a[1] || toKurus(b[0]) - toKurus(a[0]))[0];
    if (best) fees.set(g, best[0]);
  }
  return fees;
}

/** Her sporcunun en son aidat tutarı (ClubON'daki kişiye özel fiyat). */
export function latestMemberFees(invoices: ReturnType<typeof mapPayment>[]): Map<string, string> {
  const latest = new Map<string, { due: number; amount: string }>();
  for (const i of invoices) {
    if (!i.isDues || i.status === "CANCELLED") continue;
    const cur = latest.get(i.memberExternalId);
    if (!cur || i.dueDate.getTime() >= cur.due) latest.set(i.memberExternalId, { due: i.dueDate.getTime(), amount: i.amount });
  }
  return new Map([...latest].map(([k, v]) => [k, v.amount]));
}
