import { coachColor, coachPhotoUrl, initials } from "@/lib/coach-color";

/** Hoca fotoğrafı; yoksa hocanın renginde baş harfler. */
export function CoachAvatar({ coach, size = 48, ring = true }: {
  coach: { id: string; name: string; color: string | null; photoVersion: number };
  size?: number;
  ring?: boolean;
}) {
  const url = coachPhotoUrl(coach);
  const color = coachColor(coach);
  const style = { width: size, height: size, boxShadow: ring ? `0 0 0 3px ${color}` : undefined };
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={coach.name} style={style} className="shrink-0 rounded-full bg-white object-cover" />
  ) : (
    <span style={{ ...style, background: color, fontSize: size * 0.38 }} className="flex shrink-0 items-center justify-center rounded-full font-bold text-white">
      {initials(coach.name)}
    </span>
  );
}
