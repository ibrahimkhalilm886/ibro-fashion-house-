import { SupabaseClient } from "@supabase/supabase-js";

export async function createCustomerNotification(params: {
  supabase: SupabaseClient | null;
  customerId?: string | null;
  orderId?: string | null;
  orderNumber?: string | null;
  title: string;
  message: string;
}) {
  const { supabase, customerId, orderId, orderNumber, title, message } = params;
  if (!supabase || !customerId) return;

  await supabase.from("notifications").insert({
    customer_id: String(customerId),
    order_id: orderId ? String(orderId) : null,
    order_number: orderNumber ? String(orderNumber) : null,
    title,
    message,
    is_read: false,
  });
}
