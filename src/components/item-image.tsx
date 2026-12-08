/* eslint-disable @next/next/no-img-element */
export const itemImageUrl = (i: { id: string; imageVersion: number | null }) =>
  i.imageVersion ? `/api/urun/${i.id}?v=${i.imageVersion}` : null;

export function ItemImage({ item, className = "" }: { item: { id: string; name: string; imageVersion: number | null }; className?: string }) {
  const src = itemImageUrl(item);
  if (!src) return null;
  return <img src={src} alt={item.name} loading="lazy" className={`object-contain bg-white p-2 ${className}`} />;
}
