import { createClient } from "@supabase/supabase-js";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing Supabase server environment variables");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function checkRateLimit(params: {
  key: string;
  maxAttempts: number;
  windowSeconds: number;
  lockSeconds: number;
}): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const admin = getAdminClient();
  const now = new Date();

  const { data, error: selectErr } = await admin
    .from("auth_rate_limits")
    .select("key, attempts, window_started_at, locked_until")
    .eq("key", params.key)
    .maybeSingle();

  if (selectErr) {
    console.error("Rate limit select error:", selectErr.message);
    return { allowed: true, retryAfterSec: 0 };
  }

  if (data?.locked_until) {
    const lockedUntilDate = new Date(data.locked_until);
    if (lockedUntilDate > now) {
      return {
        allowed: false,
        retryAfterSec: Math.max(
          1,
          Math.ceil((lockedUntilDate.getTime() - now.getTime()) / 1000)
        ),
      };
    }
  }

  const windowStart = data?.window_started_at
    ? new Date(data.window_started_at)
    : now;
  const expiredWindow =
    (now.getTime() - windowStart.getTime()) / 1000 > params.windowSeconds;

  const nextAttempts =
    !data || expiredWindow ? 1 : Number(data.attempts || 0) + 1;
  const nextWindowStart =
    !data || expiredWindow ? now.toISOString() : data.window_started_at;
  const lockedUntil =
    nextAttempts > params.maxAttempts
      ? new Date(now.getTime() + params.lockSeconds * 1000).toISOString()
      : null;

  const { error: upsertErr } = await admin.from("auth_rate_limits").upsert(
    {
      key: params.key,
      attempts: nextAttempts,
      window_started_at: nextWindowStart,
      locked_until: lockedUntil,
    },
    { onConflict: "key" }
  );

  if (upsertErr) {
    console.error("Rate limit upsert error:", upsertErr.message);
    return { allowed: true, retryAfterSec: 0 };
  }

  if (lockedUntil) {
    return { allowed: false, retryAfterSec: params.lockSeconds };
  }

  return { allowed: true, retryAfterSec: 0 };
}
