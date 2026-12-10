/** T.C. kimlik no algoritma kontrolü (11 hane, ilk hane 0 değil, 10. ve 11. hane kontrol hanesi). */
export function isValidTc(tc: string) {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const d = tc.split("").map(Number);
  const d10 = (((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10 + 10) % 10;
  const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return d[9] === d10 && d[10] === d11;
}

/** İsim eşleştirme anahtarı: Türkçe büyük harf, aksansız, tek boşluk. */
export function nameKey(s: string) {
  return s.normalize("NFC").toLocaleUpperCase("tr-TR").replace(/[ÇĞİIÖŞÜÂÎÛ]/g, (c) => ({ Ç: "C", Ğ: "G", İ: "I", I: "I", Ö: "O", Ş: "S", Ü: "U", Â: "A", Î: "I", Û: "U" })[c] ?? c)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
}
