import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const { email, token } = await req.json();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanToken = String(token || "").trim();

  const rl = await checkRateLimit({
    key: `otp:${cleanEmail}`,
    maxAttempts: 5,
    windowSeconds: 300,
    lockSeconds: 300,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "ভুল OTP-এর সীমা শেষ। ৫ মিনিট পর চেষ্টা করুন।" },
      { status: 429 }
    );
  }

  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { data, error } = await client.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: "email",
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: "OTP সঠিক নয় বা মেয়াদ (৫ মিনিট) শেষ।" },
      { status: 400 }
    );
  }

  await admin
    .from("customer_profiles")
    .update({ email_verified: true, account_status: "active" })
    .eq("id", data.user.id);

  return NextResponse.json({ ok: true, session: data.session });
}
