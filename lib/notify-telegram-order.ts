export interface OrderTelegramPayload {
  order_number: string;
  customer_name?: string | null;
  phone?: string | null;
  customer_email?: string | null;
  delivery_address?: string | null;
  items?: Array<{
    name?: string;
    title?: string;
    size?: string;
    color?: string;
    quantity?: number;
    qty?: number;
    price?: number;
  }>;
  subtotal?: number;
  delivery_fee?: number;
  advance_amount?: number;
  total?: number;
  payment_method?: string | null;
  sender_number?: string | null;
  transaction_id?: string | null;
}

function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function notifyTelegramOrderGroup(
  order: OrderTelegramPayload
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_ORDER_CHAT_ID?.trim();

  if (!token || !chatId || !order.order_number) return;

  const itemsText =
    Array.isArray(order.items) && order.items.length > 0
      ? order.items
          .map((item, idx) => {
            const name = escapeHtml(item.name || item.title || "Item");
            const qty = Number(item.quantity ?? item.qty ?? 1);
            const meta = [item.size, item.color].filter(Boolean).join(" / ");
            const price =
              typeof item.price === "number" ? ` — ৳${item.price}` : "";
            return `${idx + 1}. ${name}${meta ? ` (${escapeHtml(meta)})` : ""} ×${qty}${price}`;
          })
          .join("\n")
      : "• Item details unavailable";

  const message = [
    "🛒 <b>New Order — IBRO Fashion House</b>",
    `<b>Order ID:</b> <code>${escapeHtml(order.order_number)}</code>`,
    `<b>Customer:</b> ${escapeHtml(order.customer_name || "N/A")}`,
    `<b>Phone:</b> <code>${escapeHtml(order.phone || "N/A")}</code>`,
    `<b>Address:</b> ${escapeHtml(order.delivery_address || "N/A")}`,
    "",
    "<b>Items:</b>",
    itemsText,
    "",
    `<b>Subtotal:</b> ৳${Number(order.subtotal || 0)} | <b>Delivery:</b> ৳${Number(order.delivery_fee || 0)}`,
    `<b>Total:</b> ৳${Number(order.total || 0)} | <b>Advance:</b> ৳${Number(order.advance_amount || 0)}`,
    `<b>Payment:</b> ${escapeHtml(order.payment_method || "bKash")} (${escapeHtml(order.sender_number || "-")})`,
    `<b>Txn ID:</b> <code>${escapeHtml(order.transaction_id || "-")}</code>`,
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("Telegram order notify failed:", res.status, errText);
    }
  } catch (err) {
    console.error("Telegram order notify error:", err);
  } finally {
    clearTimeout(timeout);
  }
}
