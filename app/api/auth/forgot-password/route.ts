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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "সঠিক Email Address দিন।" }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = await checkRateLimit({
    key: `forgot:${ip}:${email}`,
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

    const { data: existingProfile } = await admin
      .from("customer_profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (!existingProfile) {
      return NextResponse.json(
        { error: "এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি।" },
        { status: 404 }
      );
    }

    const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_SITE_URL || "";
    const { error } = await anon.auth.resetPasswordForEmail(email, {
      redirectTo: origin ? `${origin}/account` : undefined,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, requires_otp: true, email });
  } catch {
    return NextResponse.json(
      { error: "সার্ভার কনফিগারেশনে সমস্যা আছে।" },
      { status: 500 }
    );
  }
}
