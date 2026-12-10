/** "Grup Y (Yetişkinler) Ankara" → üstte "Grup Y (Yetişkinler)", altta "Ankara" (Serkan 2026-12-10). */
export function splitGroupName(name: string): [string, string] {
  const m = name.match(/^(.*\S)\s+(Ankara|İstanbul|İzmir)$/);
  return m ? [m[1], m[2]] : [name, ""];
}

export function GroupName({ name, cityClass = "text-sm font-medium opacity-80" }: { name: string; cityClass?: string }) {
  const [top, city] = splitGroupName(name);
  return (
    <span className="inline-flex flex-col leading-tight">
      <span>{top}</span>
      {city && <span className={cityClass}>{city}</span>}
    </span>
  );
}
