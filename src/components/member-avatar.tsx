import { cityColor } from "@/lib/branch-color";

/** Sporcu fotoğrafı; yoksa baş harfler. */
export function MemberAvatar({ member, size = 56, branch }: {
  member: { id: string; firstName: string; lastName: string; photoVersion: number };
  size?: number;
  branch?: string;
}) {
  const style = { width: size, height: size };
  if (member.photoVersion > 0) {
    // eslint-disable-next-line @next/next/no-img-element
    // Fotoğrafın tamamı yuvarlağın içinde ortalı görünsün, kafa kesilmesin (Serkan 2026-12-10):
    // object-contain + %10 kenar boşluğu, 3:4 dikey fotoğrafın köşeleri de daireye sığar.
    return <img src={`/api/sporcu-foto/${member.id}?v=${member.photoVersion}`} alt="" style={{ ...style, padding: Math.round(size * 0.1) }} className="shrink-0 rounded-full bg-white object-contain ring-2 ring-slate-200" />;
  }
  return (
    <span style={{ ...style, fontSize: size * 0.36 }} className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white ${cityColor(branch).solid}`}>
      {(member.firstName[0] ?? "") + (member.lastName[0] ?? "")}
    </span>
  );
}
