import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";

function getAnonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Missing Supabase public environment variables");
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "অবৈধ JSON রিকোয়েস্ট।" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "সঠিক Email Address দিন।" }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = await checkRateLimit({
    key: `otp:${ip}:${email}`,
    maxAttempts: 5,
    windowSeconds: 300,
    lockSeconds: 300,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: "অতিরিক্ত OTP রিকোয়েস্ট হয়েছে। ৫ মিনিট পর চেষ্টা করুন।",
        retry_after_sec: rl.retryAfterSec,
      },
      { status: 429 }
    );
  }

  try {
    const supabase = getAnonClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });

    if (error) {
      return NextResponse.json(
        { error: error.message || "OTP পাঠানো যায়নি।" },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, email }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Supabase configuration অনুপস্থিত।" },
      { status: 500 }
    );
  }
}
