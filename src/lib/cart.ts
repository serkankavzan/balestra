/** Veli Market sepeti: tarayıcıda (localStorage) tutulur, onaylanınca sunucuda borç + ödeme oluşur. */
export type CartLine = {
  key: string;
  itemId: string;
  memberId: string;
  memberName: string;
  name: string;
  category: string;
  unitKurus: number;
  quantity: number;
  note: string;
  multi: boolean;
};

const KEY = "balestra-sepet";
const EVENT = "sepet-degisti";

export function readCart(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeCart(lines: CartLine[]) {
  localStorage.setItem(KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event(EVENT));
}

export function addToCart(line: Omit<CartLine, "key">) {
  const lines = readCart();
  const key = `${line.itemId}|${line.memberId}|${line.note}`;
  const same = lines.find((l) => l.key === key);
  if (same && line.multi) same.quantity = Math.min(20, same.quantity + line.quantity);
  else if (!same) lines.push({ ...line, key });
  writeCart(lines);
}

export function clearCart() {
  writeCart([]);
}

export function onCartChange(fn: () => void) {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

export const fmtKurus = (kurus: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(kurus / 100);

/** Sepette bu üründen toplam kaç adet var (tüm sporcular). */
export function cartQuantityOf(itemId: string) {
  return readCart().filter((l) => l.itemId === itemId).reduce((t, l) => t + l.quantity, 0);
}
