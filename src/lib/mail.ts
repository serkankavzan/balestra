import nodemailer from "nodemailer";

/**
 * E-posta gönderimi. Ayarlar Vercel ortam değişkenlerinden gelir (Serkan girer, sohbete yazılmaz):
 * - Resend: RESEND_API_KEY + MAIL_FROM (ör. "Balestra Spor <bilgi@balestra.com.tr>")
 * - SMTP (kulüp mail kutusu / Gmail): SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM
 */
export type MailResult = { sent: true } | { sent: false; reason: string };

export function mailConfigured() {
  return !!(process.env.RESEND_API_KEY || process.env.SMTP_HOST);
}

export async function sendMail(to: string, subject: string, text: string): Promise<MailResult> {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || "";
  try {
    if (process.env.RESEND_API_KEY) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, text }),
      });
      if (!r.ok) return { sent: false, reason: `Resend ${r.status}: ${(await r.text()).slice(0, 200)}` };
      return { sent: true };
    }
    if (process.env.SMTP_HOST) {
      const port = Number(process.env.SMTP_PORT || 465);
      const t = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      await t.sendMail({ from, to, subject, text });
      return { sent: true };
    }
    return { sent: false, reason: "E-posta servisi henüz bağlanmadı" };
  } catch (e) {
    return { sent: false, reason: e instanceof Error ? e.message.slice(0, 200) : "Bilinmeyen hata" };
  }
}

export const LOGIN_URL = "https://portal.balestra.com.tr/giris";

/** Yeni veli hesabı için hoş geldin e-postası. */
export function welcomeMail(p: { name: string; email: string; password?: string }, memberName: string) {
  const subject = "Balestra Spor veli hesabınız";
  const text = `Merhaba ${p.name},\n\nBalestra Spor veli hesabınız açıldı.\n\nGiriş adresi: ${LOGIN_URL}\nKullanıcı adı: ${p.email}\n${p.password ? `Geçici şifre: ${p.password}\n\nİlk girişte kendi şifrenizi belirlemeniz istenecek.` : "Mevcut şifrenizle giriş yapabilirsiniz."}\n\nSporcu: ${memberName}\n\nBalestra Spor Kulübü`;
  return { subject, text };
}
