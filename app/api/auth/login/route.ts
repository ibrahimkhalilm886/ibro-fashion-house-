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
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return { admin, client };
}

function logLoginAsync(
  admin: ReturnType<typeof getClients>["admin"],
  payload: Record<string, unknown>
) {
  void Promise.resolve(admin.from("customer_login_logs").insert(payload)).catch(
    () => null
  );
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "অবৈধ JSON রিকোয়েস্ট।" }, { status: 400 });
  }

  const cleanEmail = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ua = req.headers.get("user-agent") || "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !password) {
    return NextResponse.json(
      { error: "সঠিক ইমেইল ও পাসওয়ার্ড দিন।" },
      { status: 400 }
    );
  }

  let admin: ReturnType<typeof getClients>["admin"];
  let client: ReturnType<typeof getClients>["client"];
  try {
    ({ admin, client } = getClients());
  } catch {
    return NextResponse.json(
      { error: "Supabase server configuration অনুপস্থিত।" },
      { status: 500 }
    );
  }

  const rl = await checkRateLimit({
    key: `login:${cleanEmail}:${ip}`,
    maxAttempts: 5,
    windowSeconds: 300,
    lockSeconds: 300,
  });

  if (!rl.allowed) {
    logLoginAsync(admin, {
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

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error || !data.user) {
    logLoginAsync(admin, {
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

  let { data: profile, error: profileErr } = await admin
    .from("customer_profiles")
    .select("id, email_verified, account_status")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile && !profileErr) {
    const byEmail = await admin
      .from("customer_profiles")
      .select("id, email_verified, account_status")
      .eq("email", cleanEmail)
      .maybeSingle();
    profile = byEmail.data;
  }

  const authEmailConfirmed = Boolean(data.user.email_confirmed_at);
  let isEmailVerified = Boolean(profile?.email_verified);

  if (!isEmailVerified && authEmailConfirmed) {
    const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
    const nextStatus =
      profile?.account_status === "suspended" ? "suspended" : "active";

    if (profile?.id) {
      const { error: updErr } = await admin
        .from("customer_profiles")
        .update({
          email_verified: true,
          account_status: nextStatus,
        })
        .eq("id", profile.id);

      if (!updErr) {
        isEmailVerified = true;
        profile = { ...profile, email_verified: true, account_status: nextStatus };
      }
    } else {
      const insertPayload: Record<string, unknown> = {
        id: data.user.id,
        email: cleanEmail,
        email_verified: true,
        account_status: nextStatus,
      };
      if (typeof meta.full_name === "string" && meta.full_name.trim()) {
        insertPayload.full_name = meta.full_name.trim();
      }
      if (typeof meta.phone === "string" && meta.phone.trim()) {
        insertPayload.phone = meta.phone.trim();
      }

      const { error: insErr } = await admin
        .from("customer_profiles")
        .insert(insertPayload);

      if (!insErr) {
        isEmailVerified = true;
        profile = {
          id: data.user.id,
          email_verified: true,
          account_status: nextStatus,
        };
      }
    }
  }

  if (!isEmailVerified) {
    logLoginAsync(admin, {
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

  if (profile?.account_status === "suspended") {
    return NextResponse.json(
      { error: "অ্যাকাউন্টটি স্থগিত (Suspended) করা হয়েছে।" },
      { status: 403 }
    );
  }

  logLoginAsync(admin, {
    customer_id: data.user.id,
    email: cleanEmail,
    status: "success",
    ip_address: ip,
    user_agent: ua,
  });

  return NextResponse.json({ ok: true, session: data.session });
}
