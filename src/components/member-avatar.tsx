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
    return <img src={`/api/sporcu-foto/${member.id}?v=${member.photoVersion}`} alt="" style={style} className="shrink-0 rounded-full bg-white object-cover ring-2 ring-white" />;
  }
  return (
    <span style={{ ...style, fontSize: size * 0.36 }} className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white ${cityColor(branch).solid}`}>
      {(member.firstName[0] ?? "") + (member.lastName[0] ?? "")}
    </span>
  );
}
