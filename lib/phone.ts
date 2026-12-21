export function normalizeBdPhone(raw: string): string | null {
  const digits = String(raw || "").replace(/\D/g, "");
  if (/^8801[3-9]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^01[3-9]\d{8}$/.test(digits)) return `+880${digits.slice(1)}`;
  if (/^1[3-9]\d{8}$/.test(digits)) return `+880${digits}`;
  return null;
}

export function buildWhatsAppLink(
  whatsappNumber: string,
  text = "Hello IBRO Fashion House"
): string {
  const normalized = normalizeBdPhone(whatsappNumber);
  const clean = (normalized || String(whatsappNumber || "")).replace(/\D/g, "");
  if (!clean) return "https://wa.me/";
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}
