/** Her şehrin kendi rengi (Serkan, 2026-12-09): İstanbul mavi, Ankara kırmızı, İzmir yeşil. */
export type CityColor = { solid: string; soft: string; border: string; text: string };

const COLORS: Record<string, CityColor> = {
  istanbul: { solid: "bg-sky-600", soft: "bg-sky-100 text-sky-900", border: "border-l-sky-600", text: "text-sky-700" },
  ankara: { solid: "bg-rose-600", soft: "bg-rose-100 text-rose-900", border: "border-l-rose-600", text: "text-rose-700" },
  izmir: { solid: "bg-emerald-600", soft: "bg-emerald-100 text-emerald-900", border: "border-l-emerald-600", text: "text-emerald-700" },
};
const OTHER: CityColor = { solid: "bg-slate-600", soft: "bg-slate-100 text-slate-800", border: "border-l-slate-500", text: "text-slate-700" };

export function cityColor(branchName: string | null | undefined): CityColor {
  const n = (branchName ?? "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/i̇/g, "i").normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const k of Object.keys(COLORS)) if (n.startsWith(k)) return COLORS[k];
  return OTHER;
}
