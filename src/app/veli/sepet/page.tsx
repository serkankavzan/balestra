import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "Sepetim" };

export default async function CartPage() {
  await requireUser(["PARENT"]);
  return <CartView />;
}
