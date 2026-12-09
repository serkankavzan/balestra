/** Her şehrin kendi rengi (Serkan, 2026-12-09): İstanbul mavi, Ankara kırmızı, İzmir yeşil. */
export type CityColor = { solid: string; soft: string; border: string; text: string; tile: string };

const COLORS: Record<string, CityColor> = {
  istanbul: { solid: "bg-sky-600", soft: "bg-sky-100 text-sky-900", border: "border-l-sky-600", text: "text-sky-700", tile: "bg-sky-50 text-sky-900 ring-1 ring-sky-200 border-l-8 border-l-sky-400" },
  ankara: { solid: "bg-rose-600", soft: "bg-rose-100 text-rose-900", border: "border-l-rose-600", text: "text-rose-700", tile: "bg-rose-50 text-rose-900 ring-1 ring-rose-200 border-l-8 border-l-rose-400" },
  izmir: { solid: "bg-emerald-600", soft: "bg-emerald-100 text-emerald-900", border: "border-l-emerald-600", text: "text-emerald-700", tile: "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 border-l-8 border-l-emerald-400" },
};
const OTHER: CityColor = { solid: "bg-slate-600", soft: "bg-slate-100 text-slate-800", border: "border-l-slate-500", text: "text-slate-700", tile: "bg-slate-50 text-slate-800 ring-1 ring-slate-200 border-l-8 border-l-slate-400" };

export function cityColor(branchName: string | null | undefined): CityColor {
  const n = (branchName ?? "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/i̇/g, "i").normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const k of Object.keys(COLORS)) if (n.startsWith(k)) return COLORS[k];
  return OTHER;
}
