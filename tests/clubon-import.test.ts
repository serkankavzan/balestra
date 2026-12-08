import { describe, expect, it } from "vitest";
import { branchCity, normalizeBranch, inferGroupFees, invoiceType, mapMember, mapPayment, planParents, type ClubOnMember, type ClubOnPayment } from "@/lib/import/clubon";

const member = (o: Partial<ClubOnMember>): ClubOnMember => ({
  id: "m1", first_name: "ali", last_name: "veli", email: "Aile@Ornek.com", phone: null, date_of_birth: "2015-03-02T00:00:00.000Z",
  membership_status: "active", start_date: "2026-09-01T00:00:00.000Z", end_date: null, emergency_name: null, emergency_phone: null,
  emergency_relation: null, created_at: "2026-01-01T10:00:00.000Z", sport: "Eskrim", training_group: "GRUP-2 ANK", branch: "ANKARA ODTÜ",
  member_group: "U12", national_id_number: null, address: null, mother_name: "Ayşe Veli", father_name: null, mother_phone: "+905551112233",
  father_phone: null, school_name: null, ...o,
});
const pay = (o: Partial<ClubOnPayment>): ClubOnPayment => ({
  id: "p1", memberId: { id: "m1" }, totalAmount: 7500, amount: 7500, currency: "TRY", status: "paid", dueDate: "2026-11-05T00:00:00.000Z",
  paidDate: "2026-11-03T00:00:00.000Z", paymentType: "AİDAT", paymentMethod: "bank_transfer", notes: null, updatedAt: "2026-11-03T09:00:00.000Z", ...o,
});

describe("ClubON içe aktarma", () => {
  it("sporcuyu eşler", () => {
    const m = mapMember(member({ membership_status: "expired" }));
    expect(m).toMatchObject({ firstName: "ALİ", lastName: "VELİ", email: "aile@ornek.com", status: "PASSIVE", branch: "Ankara ODTÜ", group: "GRUP-2 ANK" });
    expect(m.birthDate?.toISOString().slice(0, 10)).toBe("2015-03-02");
    expect(branchCity("İSTANBUL BEYLİKDÜZÜ")).toBe("İstanbul");
  });
  it("kardeşleri tek veli hesabında birleştirir, e-postasızları sayar", () => {
    const r = planParents([member({}), member({ id: "m2", email: "aile@ornek.com", mother_name: null, father_name: "Mehmet Veli" }), member({ id: "m3", email: null })]);
    expect(r.withoutEmail).toBe(1);
    expect(r.parents).toHaveLength(1);
    expect(r.parents[0]).toMatchObject({ email: "aile@ornek.com", name: "Ayşe Veli", phone: "+905551112233" });
    expect(r.parents[0].members.map((x) => x.relation)).toEqual(["Anne", "Baba"]);
  });
  it("ödeme türlerini ve durumlarını eşler", () => {
    const groups = new Set(["GRUP-2 ANK"]);
    expect(invoiceType("Private Lesson Credit")).toBe("ÖZEL DERS");
    expect(invoiceType("İZMİR PERFORMANS")).toBe("İZMİR PERFORMANS");
    expect(mapPayment(pay({ paymentType: "İZMİR PERFORMANS" }), groups)).toMatchObject({ isDues: true, period: "2026-11" });
    expect(mapPayment(pay({ paymentType: "MALZEME" }), groups)).toMatchObject({ isDues: false, period: null });
    expect(invoiceType("MALZEME")).toBe("MALZEME");
    const p = mapPayment(pay({}), groups);
    expect(p).toMatchObject({ status: "PAID", method: "TRANSFER", amount: "7500.00", period: "2026-11", type: "AİDAT" });
    expect(mapPayment(pay({ status: "overdue", paidDate: null }), groups)).toMatchObject({ status: "OPEN", paidAt: null });
    expect(mapPayment(pay({ status: "cancelled" }), groups).status).toBe("CANCELLED");
  });
  it("grup aidatını en sık tutardan bulur", () => {
    const members = [mapMember(member({})), mapMember(member({ id: "m2" }))];
    const invs = [pay({}), pay({ id: "p2" }), pay({ id: "p3", memberId: { id: "m2" }, totalAmount: 6000 })].map((p) => mapPayment(p, new Set()));
    expect(inferGroupFees(members, invs).get("GRUP-2 ANK")).toBe("7500.00");
  });
});

describe("şubeler", () => {
  it("ClubON şubeleri kulübün 3 şubesine bağlanır", () => {
    expect(normalizeBranch("İSTANBUL BEYLİKDÜZÜ")).toBe("İstanbul Beylikdüzü");
    expect(normalizeBranch("ANKARA ODTÜ")).toBe("Ankara ODTÜ");
    expect(normalizeBranch("İZMİR")).toBe("İzmir Bayraklı");
    expect(normalizeBranch("İZMİR HALKAPINAR")).toBe("İzmir Bayraklı");
  });
});
