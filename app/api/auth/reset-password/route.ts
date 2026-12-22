import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";

function getClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    throw new Error("Missing Supabase environment variables");
  }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const anon = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { admin, anon };
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "অবৈধ JSON রিকোয়েস্ট।" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const token = String(body.token || "").replace(/\D/g, "").trim();
  const newPassword = String(body.password || "");
  const confirmPassword = String(body.confirm_password || "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6,12}$/.test(token)) {
    return NextResponse.json(
      { error: "সঠিক ইমেইল ও ৬–১২ ডিজিটের OTP কোড দিন।" },
      { status: 400 }
    );
  }
  if (newPassword.length < 8 || newPassword !== confirmPassword) {
    return NextResponse.json(
      { error: "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং দুটো মিলতে হবে।" },
      { status: 400 }
    );
  }

  const rl = await checkRateLimit({
    key: `reset:${email}`,
    maxAttempts: 5,
    windowSeconds: 300,
    lockSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "অতিরিক্ত চেষ্টা হয়েছে। ৫ মিনিট পর চেষ্টা করুন।" },
      { status: 429 }
    );
  }

  try {
    const { admin, anon } = getClients();

    let { data: verified, error: verifyErr } = await anon.auth.verifyOtp({
      email,
      token,
      type: "recovery",
    });

    if (verifyErr || !verified.user) {
      const retry = await anon.auth.verifyOtp({
        email,
        token,
        type: "email",
      });
      verified = retry.data;
      verifyErr = retry.error;
    }

    if (verifyErr || !verified.user) {
      return NextResponse.json(
        { error: verifyErr?.message || "OTP সঠিক নয় বা মেয়াদ শেষ।" },
        { status: 400 }
      );
    }

    const { error: updErr } = await admin.auth.admin.updateUserById(
      verified.user.id,
      { password: newPassword, email_confirm: true }
    );

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    const meta = (verified.user.user_metadata || {}) as Record<string, unknown>;
    const { data: existingProfile } = await admin
      .from("customer_profiles")
      .select("id, full_name, phone")
      .eq("id", verified.user.id)
      .maybeSingle();

    const profilePayload: Record<string, unknown> = {
      id: verified.user.id,
      email,
      email_verified: true,
      account_status: "active",
    };

    if (!existingProfile?.full_name && typeof meta.full_name === "string" && meta.full_name.trim()) {
      profilePayload.full_name = meta.full_name.trim();
    }
    if (!existingProfile?.phone && typeof meta.phone === "string" && meta.phone.trim()) {
      profilePayload.phone = meta.phone.trim();
    }

    const { error: profileErr } = await admin
      .from("customer_profiles")
      .upsert(profilePayload, { onConflict: "id" });

    if (profileErr) {
      return NextResponse.json(
        { error: `পাসওয়ার্ড আপডেট হলেও প্রোফাইল সেভ করা যায়নি: ${profileErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "পাসওয়ার্ড রিসেট করা যায়নি।" },
      { status: 500 }
    );
  }
}
