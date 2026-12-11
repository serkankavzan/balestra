/** Sporcu sayfası bölümü (Serkan 2026-12-11): çerçeveli kart + renkli başlık şeridi, bölümler bir bakışta ayrılsın. */
const TONES = {
  sky: { ring: "ring-sky-200", head: "bg-sky-600" },
  rose: { ring: "ring-rose-200", head: "bg-rose-600" },
  emerald: { ring: "ring-emerald-200", head: "bg-emerald-600" },
  violet: { ring: "ring-violet-200", head: "bg-violet-600" },
  teal: { ring: "ring-teal-200", head: "bg-teal-600" },
  amber: { ring: "ring-amber-200", head: "bg-amber-500" },
  indigo: { ring: "ring-indigo-200", head: "bg-indigo-600" },
  slate: { ring: "ring-slate-300", head: "bg-slate-600" },
} as const;
export type Tone = keyof typeof TONES;

export function SectionBox({ id, icon, title, tone, right, children }: {
  id?: string; icon: string; title: string; tone: Tone; right?: React.ReactNode; children: React.ReactNode;
}) {
  const t = TONES[tone];
  return (
    <section id={id} className={`scroll-mt-24 overflow-hidden rounded-2xl bg-white shadow-sm ring-2 ${t.ring}`}>
      <header className={`flex flex-wrap items-center gap-2 px-4 py-3 text-white ${t.head}`}>
        <h2 className="text-lg font-bold">{icon} {title}</h2>
        {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
      </header>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}
