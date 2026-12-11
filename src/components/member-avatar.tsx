import { cityColor } from "@/lib/branch-color";

/** Sporcu fotoğrafı; yoksa baş harfler. */
export function MemberAvatar({ member, size = 56, branch }: {
  member: { id: string; firstName: string; lastName: string; photoVersion: number };
  size?: number;
  branch?: string;
}) {
  const style = { width: size, height: size };
  if (member.photoVersion > 0) {
    // Küçük yuvarlaklarda yalnız baş ve omuzlar (Serkan 2026-12-11): fotoğraf daireyi doldurur,
    // üst-ortaya yakınlaştırılır. Profil sayfasında fotoğrafın tamamı ayrıca büyük gösterilir.
    return (
      <span style={style} className="relative block shrink-0 overflow-hidden rounded-full bg-slate-100 ring-2 ring-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/sporcu-foto/${member.id}?v=${member.photoVersion}`} alt="" className="h-full w-full object-cover"
          style={{ objectPosition: "50% 15%", transform: "scale(1.45)", transformOrigin: "50% 12%" }} />
      </span>
    );
  }
  return (
    <span style={{ ...style, fontSize: size * 0.36 }} className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white ${cityColor(branch).solid}`}>
      {(member.firstName[0] ?? "") + (member.lastName[0] ?? "")}
    </span>
  );
}
