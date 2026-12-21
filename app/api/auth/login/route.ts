import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const { email, password } = await req.json();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ua = req.headers.get("user-agent") || "";

  const rl = await checkRateLimit({
    key: `login:${cleanEmail}:${ip}`,
    maxAttempts: 5,
    windowSeconds: 300,
    lockSeconds: 300,
  });

  if (!rl.allowed) {
    await admin.from("customer_login_logs").insert({
      email: cleanEmail,
      status: "rate_limited",
      ip_address: ip,
      user_agent: ua,
    });
    return NextResponse.json(
      { error: "অতিরিক্ত লগইন চেষ্টা। ৫ মিনিট পর চেষ্টা করুন।" },
      { status: 429 }
    );
  }

  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error || !data.user) {
    await admin.from("customer_login_logs").insert({
      email: cleanEmail,
      status: "failed",
      ip_address: ip,
      user_agent: ua,
    });
    return NextResponse.json(
      { error: "ইমেইল বা পাসওয়ার্ড সঠিক নয়।" },
      { status: 401 }
    );
  }

  const { data: profile } = await admin
    .from("customer_profiles")
    .select("email_verified, account_status")
    .eq("id", data.user.id)
    .single();

  if (!profile?.email_verified) {
    await admin.from("customer_login_logs").insert({
      customer_id: data.user.id,
      email: cleanEmail,
      status: "blocked_unverified",
      ip_address: ip,
      user_agent: ua,
    });
    return NextResponse.json(
      { error: "আগে ইমেইল OTP ভেরিফাই করুন।" },
      { status: 403 }
    );
  }

  if (profile.account_status === "suspended") {
    return NextResponse.json(
      { error: "অ্যাকাউন্টটি স্থগিত (Suspended) করা হয়েছে।" },
      { status: 403 }
    );
  }

  await admin.from("customer_login_logs").insert({
    customer_id: data.user.id,
    email: cleanEmail,
    status: "success",
    ip_address: ip,
    user_agent: ua,
  });

  return NextResponse.json({ ok: true, session: data.session });
}
