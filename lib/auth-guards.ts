import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export function normalizeBdPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (/^8801[3-9]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^01[3-9]\d{8}$/.test(digits)) return `+880${digits.slice(1)}`;
  if (/^1[3-9]\d{8}$/.test(digits)) return `+880${digits}`;
  return null;
}

export function buildWhatsAppLink(
  whatsappNumber: string,
  text = "Hello IBRO Fashion House"
): string {
  const clean = whatsappNumber.replace(/\D/g, "");
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export async function checkRateLimit(params: {
  key: string;
  maxAttempts: number;
  windowSeconds: number;
  lockSeconds: number;
}) {
  const now = new Date();
  const { data } = await supabaseAdmin
    .from("auth_rate_limits")
    .select("*")
    .eq("key", params.key)
    .maybeSingle();

  if (data?.locked_until && new Date(data.locked_until) > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil(
        (new Date(data.locked_until).getTime() - now.getTime()) / 1000
      ),
    };
  }

  const windowStart = data ? new Date(data.window_started_at) : now;
  const expiredWindow =
    (now.getTime() - windowStart.getTime()) / 1000 > params.windowSeconds;

  const nextAttempts = !data || expiredWindow ? 1 : data.attempts + 1;
  const nextWindowStart =
    !data || expiredWindow ? now.toISOString() : data.window_started_at;
  const lockedUntil =
    nextAttempts > params.maxAttempts
      ? new Date(now.getTime() + params.lockSeconds * 1000).toISOString()
      : null;

  await supabaseAdmin.from("auth_rate_limits").upsert({
    key: params.key,
    attempts: nextAttempts,
    window_started_at: nextWindowStart,
    locked_until: lockedUntil,
  });

  if (lockedUntil) {
    return { allowed: false, retryAfterSec: params.lockSeconds };
  }
  return { allowed: true, retryAfterSec: 0 };
}
