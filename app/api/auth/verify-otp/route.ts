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

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return { client, admin };
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "অবৈধ JSON রিকোয়েস্ট।" }, { status: 400 });
  }

  const cleanEmail = String(body.email || "").trim().toLowerCase();
  const cleanToken = String(body.token || "").replace(/\D/g, "").trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !/^\d{6,12}$/.test(cleanToken)) {
    return NextResponse.json(
      { error: "সঠিক Email ও ৬–১২ ডিজিটের OTP দিন।" },
      { status: 400 }
    );
  }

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

  try {
    const { client, admin } = getClients();

    let { data, error } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: "email",
    });

    if (error || !data.user) {
      const retry = await client.auth.verifyOtp({
        email: cleanEmail,
        token: cleanToken,
        type: "signup",
      });
      data = retry.data;
      error = retry.error;
    }

    if (error || !data.user) {
      return NextResponse.json(
        { error: error?.message || "OTP সঠিক নয় বা মেয়াদ (৫ মিনিট) শেষ।" },
        { status: 400 }
      );
    }

    const { error: profileErr } = await admin
      .from("customer_profiles")
      .upsert(
        {
          id: data.user.id,
          email: cleanEmail,
          email_verified: true,
          account_status: "active",
        },
        { onConflict: "id" }
      );

    if (profileErr) {
      return NextResponse.json(
        { error: "প্রোফাইল আপডেট করা যায়নি।" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, session: data.session }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "সার্ভার কনফিগারেশনে সমস্যা আছে।" },
      { status: 500 }
    );
  }
}
