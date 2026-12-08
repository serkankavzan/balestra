import { logout } from "@/app/giris/actions";

export function LogoutButton({ className = "" }: { className?: string }) {
  return (
    <form action={logout}>
      <button className={`text-sm text-slate-500 hover:text-slate-900 ${className}`}>Çıkış</button>
    </form>
  );
}
