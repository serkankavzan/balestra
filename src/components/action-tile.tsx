import Link from "next/link";

export type TileColor = "blue" | "green" | "red" | "amber" | "violet" | "slate" | "teal"
  | "lime" | "sky" | "indigo" | "cyan" | "stone" | "fuchsia" | "orange" | "darkgreen" | "rose" | "zinc";

const colors: Record<TileColor, string> = {
  blue: "bg-brand-600 hover:bg-brand-700 text-white",
  green: "bg-emerald-600 hover:bg-emerald-700 text-white",
  red: "bg-accent-500 hover:bg-red-800 text-white",
  amber: "bg-amber-500 hover:bg-amber-600 text-white",
  violet: "bg-violet-600 hover:bg-violet-700 text-white",
  teal: "bg-teal-600 hover:bg-teal-700 text-white",
  slate: "bg-slate-700 hover:bg-slate-800 text-white",
  lime: "bg-lime-600 hover:bg-lime-700 text-white",
  sky: "bg-sky-500 hover:bg-sky-600 text-white",
  indigo: "bg-indigo-600 hover:bg-indigo-700 text-white",
  cyan: "bg-cyan-700 hover:bg-cyan-800 text-white",
  stone: "bg-stone-600 hover:bg-stone-700 text-white",
  fuchsia: "bg-fuchsia-600 hover:bg-fuchsia-700 text-white",
  orange: "bg-orange-600 hover:bg-orange-700 text-white",
  darkgreen: "bg-emerald-800 hover:bg-emerald-900 text-white",
  rose: "bg-rose-500 hover:bg-rose-600 text-white",
  zinc: "bg-zinc-500 hover:bg-zinc-600 text-white",
};

export function ActionTile({
  href,
  title,
  hint,
  badge,
  color,
  icon,
  compact = false,
}: {
  href: string;
  title: string;
  hint: string;
  badge?: string;
  color: TileColor;
  icon: React.ReactNode;
  /** Küçük kart: ana sayfalarda üçlü dizilip tek ekrana sığar */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <Link href={href}
        className={`group relative flex min-h-28 flex-col justify-between gap-2 rounded-2xl p-3 shadow-sm transition active:scale-[0.98] ${colors[color]}`}>
        <div className="flex items-start justify-between gap-1">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
          {badge && <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-slate-900">{badge}</span>}
        </div>
        <div>
          <p className="text-sm font-bold leading-tight">{title}</p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/80">{hint}</p>
        </div>
      </Link>
    );
  }
  return (
    <Link
      href={href}
      className={`group relative flex min-h-36 flex-col justify-between rounded-2xl p-5 shadow-sm transition active:scale-[0.98] ${colors[color]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">{icon}</span>
        {badge && <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-slate-900">{badge}</span>}
      </div>
      <div>
        <p className="text-lg font-bold leading-tight">{title}</p>
        <p className="mt-1 text-sm text-white/80">{hint}</p>
      </div>
    </Link>
  );
}

const p = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const svg = (d: React.ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>{d}</svg>
);

export const Icons = {
  chart: svg(<><path {...p} d="M3 3v18h18" /><path {...p} d="M7 15l4-4 3 3 6-7" /><path {...p} d="M16 7h4v4" /></>),
  cash: svg(<><rect {...p} x="2" y="6" width="20" height="12" rx="2" /><circle {...p} cx="12" cy="12" r="3" /></>),
  history: svg(<><path {...p} d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path {...p} d="M3 3v5h5M12 7v5l3 2" /></>),
  alert: svg(<><circle {...p} cx="12" cy="12" r="9" /><path {...p} d="M12 7v6M12 17h.01" /></>),
  calendar: svg(<><rect {...p} x="3" y="5" width="18" height="16" rx="2" /><path {...p} d="M3 10h18M8 3v4M16 3v4M12 14v4M10 16h4" /></>),
  userPlus: svg(<><circle {...p} cx="9" cy="8" r="4" /><path {...p} d="M2 21c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6" /></>),
  users: svg(<><circle {...p} cx="9" cy="8" r="4" /><path {...p} d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-6" /></>),
  key: svg(<><circle {...p} cx="8" cy="15" r="4" /><path {...p} d="M11 12l9-9M17 6l3 3M15 8l2 2" /></>),
  check: svg(<><circle {...p} cx="12" cy="12" r="9" /><path {...p} d="M8 12l3 3 5-6" /></>),
  upload: svg(<><path {...p} d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></>),
  shirt: svg(<path {...p} d="M8 3l-5 3 2 5 3-1v11h8V10l3 1 2-5-5-3a4 4 0 0 1-8 0z" />),
  sword: svg(<><path {...p} d="M14.5 3H21v6.5L9 21l-6-6L14.5 3z" /><path {...p} d="M5 13l6 6M3 21l3-3" /></>),
  lesson: svg(<><path {...p} d="M4 4l12 12M14 18l4-4M16 16l4 4M4 4l1.5 3.5M4 4l3.5 1.5" /><path {...p} d="M20 4L8 16M6 14l4 4M8 16l-4 4M20 4l-1.5 3.5M20 4l-3.5 1.5" /></>),
  trip: svg(<><path {...p} d="M3 17h18M5 17V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v9" /><circle {...p} cx="8" cy="19" r="2" /><circle {...p} cx="16" cy="19" r="2" /><path {...p} d="M5 11h14" /></>),
  cart: svg(<><circle {...p} cx="9" cy="20" r="1.5" /><circle {...p} cx="18" cy="20" r="1.5" /><path {...p} d="M2 3h3l3 12h11l2-8H6" /></>),
  tag: svg(<><path {...p} d="M3 12V3h9l9 9-9 9-9-9z" /><circle {...p} cx="7.5" cy="7.5" r="1.5" /></>),
  plus: svg(<path {...p} d="M12 5v14M5 12h14" />),
  chat: svg(<path {...p} d="M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.6A8 8 0 1 1 21 12z" />),
  user: svg(<><circle {...p} cx="12" cy="8" r="4" /><path {...p} d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>),
  home: svg(<path {...p} d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />),
  search: svg(<><circle {...p} cx="11" cy="11" r="7" /><path {...p} d="M21 21l-5-5" /></>),
};
