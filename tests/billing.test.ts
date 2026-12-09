import { describe, expect, it } from "vitest";
import {
  daysOverdue, dueDateFor, fromKurus, isOverdue, overdueCutoff, parseAmount, periodLabel, periodOf, planMonthlyDues, sumKurus, toKurus,
} from "@/lib/billing";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("tutarlar", () => {
  it("Türkçe ve noktalı biçimleri kuruşa çevirir", () => {
    expect(toKurus("7.500,00")).toBe(750000);
    expect(toKurus("7500.5")).toBe(750050);
    expect(toKurus(13500)).toBe(1350000);
    expect(toKurus("0,1")).toBe(10);
  });
  it("kayan nokta hatası olmadan toplar", () => {
    expect(fromKurus(sumKurus(["0.10", "0.20"]))).toBe("0.30");
  });
  it("negatif veya bozuk tutarı reddeder", () => {
    expect(() => toKurus("-5")).toThrow();
    expect(() => toKurus("abc")).toThrow();
  });
});

describe("dönemler", () => {
  it("dönem ve son ödeme günü", () => {
    expect(periodOf(d("2026-12-31"))).toBe("2026-12");
    expect(dueDateFor("2026-02", 31).toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(dueDateFor("2026-12").toISOString().slice(0, 10)).toBe("2026-12-05");
    expect(periodLabel("2026-09")).toBe("Eylül 2026");
  });
  it("gecikmeyi hesaplar", () => {
    const inv = { status: "OPEN" as const, dueDate: d("2026-12-05") };
    expect(isOverdue(inv, d("2026-12-05"))).toBe(false);
    expect(isOverdue(inv, d("2026-12-06"))).toBe(true);
    expect(daysOverdue(inv, d("2026-12-15"))).toBe(10);
    expect(isOverdue({ ...inv, status: "PAID" }, d("2027-01-01"))).toBe(false);
  });
});

describe("aylık aidat planı", () => {
  const group = { name: "ANK GRUP-4", monthlyFee: "7500.00" };
  const base = { status: "ACTIVE" as const, startDate: d("2026-01-01"), endDate: null, group };

  it("sözleşme ücreti grup ücretinden önce gelir, grupsuz ama ücretli sporcuya da yazılır", () => {
    const plan = planMonthlyDues(
      [
        { ...base, memberId: "kardes", monthlyFee: "6000" },
        { ...base, memberId: "grupsuz-ucretli", group: null, monthlyFee: "5000" },
      ],
      "2027-01",
      new Set(),
    );
    expect(plan.map((p) => [p.memberId, p.amount, p.description])).toEqual([
      ["kardes", "6000.00", "Ocak 2027 aidatı · ANK GRUP-4"],
      ["grupsuz-ucretli", "5000.00", "Ocak 2027 aidatı"],
    ]);
  });

  it("yalnızca uygun üyelere aidat çıkarır", () => {
    const plan = planMonthlyDues(
      [
        { ...base, memberId: "aktif" },
        { ...base, memberId: "pasif", status: "PASSIVE" },
        { ...base, memberId: "grupsuz", group: null },
        { ...base, memberId: "yeni", startDate: d("2027-01-10") },
        { ...base, memberId: "ayrildi", endDate: d("2026-11-30") },
        { ...base, memberId: "zaten" },
        { ...base, memberId: "ay-ici-basladi", startDate: d("2026-12-20") },
      ],
      "2026-12",
      new Set(["zaten"]),
    );
    expect(plan.map((p) => p.memberId)).toEqual(["aktif", "ay-ici-basladi"]);
    expect(plan[0]).toMatchObject({ amount: "7500.00", period: "2026-12", description: "Aralık 2026 aidatı · ANK GRUP-4" });
    expect(plan[0].dueDate.toISOString().slice(0, 10)).toBe("2026-12-05");
  });

  it("üyeye özel aidatı grup aidatından önce kullanır", () => {
    const plan = planMonthlyDues([{ ...base, memberId: "indirimli", monthlyFee: "6000" }], "2026-12", new Set());
    expect(plan[0].amount).toBe("6000.00");
  });
});

describe("gecikme kuralı (ayın 5'i)", () => {
  const d = (s: string) => new Date(s + "T00:00:00Z");
  const inv = (due: string) => ({ status: "OPEN" as const, dueDate: d(due) });

  it("ayın 1'inde kesilen aidat 5'ine kadar gecikmiş sayılmaz", () => {
    expect(isOverdue(inv("2026-12-01"), d("2026-12-05"))).toBe(false);
    expect(isOverdue(inv("2026-12-01"), d("2026-12-06"))).toBe(true);
    expect(daysOverdue(inv("2026-12-01"), d("2026-12-08"))).toBe(3);
  });

  it("gelecek ayın aidatı gecikmiş görünmez", () => {
    expect(isOverdue(inv("2027-01-01"), d("2026-12-08"))).toBe(false);
    expect(isOverdue(inv("2027-01-05"), d("2027-01-05"))).toBe(false);
  });

  it("sorgu sınırı isOverdue ile aynı sonucu verir", () => {
    for (const today of ["2026-12-03", "2026-12-05", "2026-12-06", "2026-12-08", "2027-01-02"]) {
      for (const due of ["2026-11-01", "2026-11-20", "2026-12-01", "2026-12-05", "2026-12-07", "2027-01-01"]) {
        expect(d(due) < overdueCutoff(d(today))).toBe(isOverdue(inv(due), d(today)));
      }
    }
  });
});

describe("tutar yazımı", () => {
  it("Türkçe binlik noktayı tanır", () => {
    expect(toKurus("9.800")).toBe(980000);
    expect(toKurus("1.250.000")).toBe(125000000);
    expect(toKurus("1.250,50")).toBe(125050);
    expect(toKurus("9.80")).toBe(980);
    expect(toKurus("1250.5")).toBe(125050);
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("3.500 TL")).toBe(350000);
  });
});
