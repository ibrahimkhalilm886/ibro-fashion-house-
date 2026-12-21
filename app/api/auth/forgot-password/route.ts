import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";

function resolveSiteOrigin(req: NextRequest): string {
  const headerOrigin = req.headers.get("origin")?.trim();
  if (headerOrigin) return headerOrigin.replace(/\/+$/, "");

  const forwardedHost = req.headers.get("x-forwarded-host")?.trim();
  const forwardedProto = req.headers.get("x-forwarded-proto")?.trim() || "https";
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;

  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, "");

  return "";
}

export async function POST(req: NextRequest) {
  let body: { email?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "অবৈধ JSON রিকোয়েস্ট।" }, { status: 400 });
  }

  const cleanEmail = String(body.email || "").trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return NextResponse.json({ error: "সঠিক ইমেইল দিন।" }, { status: 400 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { error: "Supabase environment variables কনফিগার করা নেই।" },
      { status: 500 }
    );
  }

  const rl = await checkRateLimit({
    key: `reset:${cleanEmail}`,
    maxAttempts: 3,
    windowSeconds: 300,
    lockSeconds: 300,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: "অতিরিক্ত অনুরোধ। ৫ মিনিট পর চেষ্টা করুন।",
        retry_after_sec: rl.retryAfterSec,
      },
      { status: 429 }
    );
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const origin = resolveSiteOrigin(req);
  const redirectTo = origin ? `${origin}/reset-password` : undefined;

  const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
    ...(redirectTo ? { redirectTo } : {}),
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
