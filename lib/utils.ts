export const TRACKING_STAGES = [
  "Order Placed",
  "Processing",
  "In Courier",
  "Out for Delivery",
  "Delivered",
] as const;

export function buildCustomerId(input: {
  id?: string;
  email?: string;
  phone?: string;
  customer_code?: string;
}): string {
  if (input.customer_code && input.customer_code.trim()) {
    return input.customer_code.trim();
  }
  const seed = String(input.id || input.email || input.phone || "0");
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  }
  return `IBRO-${String(hash).padStart(5, "0")}`;
}

export function classifyOrderStatus(
  status: string
): "delivered" | "cancelled" | "returned" | "courier" | "processing" | "placed" {
  const s = String(status || "").toLowerCase();
  if (s.includes("return")) return "returned";
  if (s.includes("cancel")) return "cancelled";
  if (s.includes("deliver")) return "delivered";
  if (s.includes("out for delivery")) return "courier";
  if (
    s.includes("courier") ||
    s.includes("ship") ||
    s.includes("transit") ||
    s.includes("hub")
  ) {
    return "courier";
  }
  if (s.includes("process") || s.includes("confirm") || s.includes("pack")) {
    return "processing";
  }
  return "placed";
}

export function getStageIndex(status: string): number {
  const kind = classifyOrderStatus(status);
  if (kind === "delivered") return 4;
  if (String(status || "").toLowerCase().includes("out for delivery")) return 3;
  if (kind === "courier") return 2;
  if (kind === "processing") return 1;
  return 0;
}

export function withCacheBust(url: string, key?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(key ?? Date.now()))}`;
}
