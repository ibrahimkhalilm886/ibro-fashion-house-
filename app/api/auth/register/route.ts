import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";
import { normalizeBdPhone } from "@/lib/phone";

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

async function findAuthUserByEmail(
  admin: ReturnType<typeof getAdminClient>,
  email: string
) {
  let page = 1;
  const perPage = 200;

  while (page <= 10) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;

    const found = data.users.find(
      (u) => (u.email || "").trim().toLowerCase() === email
    );
    if (found) return found;

    if (data.users.length < perPage) break;
    page += 1;
  }

  return null;
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "অবৈধ JSON রিকোয়েস্ট।" }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = await checkRateLimit({
    key: `reg:${ip}`,
    maxAttempts: 5,
    windowSeconds: 300,
    lockSeconds: 300,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: "অতিরিক্ত চেষ্টা হয়েছে। ৫ মিনিট পর চেষ্টা করুন।",
        retry_after_sec: rl.retryAfterSec,
      },
      { status: 429 }
    );
  }

  const fullName = String(body.full_name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const confirmPassword = String(body.confirm_password || "");
  const phone = normalizeBdPhone(String(body.phone || ""));
  const rawWhatsapp = String(body.whatsapp_number || "").trim();
  const whatsapp = rawWhatsapp ? normalizeBdPhone(rawWhatsapp) : null;
  const emailVerified = Boolean(body.email_verified);

  if (
    !fullName ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !phone ||
    password.length < 8
  ) {
    return NextResponse.json(
      { error: "নাম, সঠিক ইমেইল, মোবাইল নম্বর ও কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।" },
      { status: 400 }
    );
  }

  if (rawWhatsapp && !whatsapp) {
    return NextResponse.json(
      { error: "WhatsApp নম্বরটি সঠিক নয় (01XXXXXXXXX ফরম্যাটে দিন)।" },
      { status: 400 }
    );
  }

  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "Password ও Confirm Password মিলছে না।" },
      { status: 400 }
    );
  }

  let admin: ReturnType<typeof getAdminClient>;
  try {
    admin = getAdminClient();
  } catch {
    return NextResponse.json(
      { error: "Supabase server configuration অনুপস্থিত।" },
      { status: 500 }
    );
  }

  const { data: existingEmailProfile } = await admin
    .from("customer_profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (existingEmailProfile) {
    return NextResponse.json(
      { error: "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে Login করুন।" },
      { status: 409 }
    );
  }

  const phoneDigits = phone.replace(/\D/g, "");
  const { data: existingPhones, error: phoneErr } = await admin
    .from("customer_profiles")
    .select("id, phone");

  if (phoneErr) {
    return NextResponse.json({ error: "নম্বর যাচাই করা যায়নি।" }, { status: 500 });
  }

  if (
    existingPhones?.some(
      (r) => String(r.phone || "").replace(/\D/g, "") === phoneDigits
    )
  ) {
    return NextResponse.json(
      { error: "এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট রয়েছে।" },
      { status: 409 }
    );
  }

  let authUserId: string | null = null;
  let reusedExistingAuthUser = false;

  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: emailVerified,
    user_metadata: {
      full_name: fullName,
      phone,
      whatsapp_number: whatsapp || "",
    },
  });

  if (authErr || !authData.user) {
    const msg = authErr?.message || "রেজিস্ট্রেশন ব্যর্থ হয়েছে।";
    const alreadyExists = /already|exists|registered/i.test(msg);

    if (!alreadyExists) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const existingAuthUser = await findAuthUserByEmail(admin, email);
    if (!existingAuthUser) {
      return NextResponse.json(
        { error: "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে Login করুন।" },
        { status: 409 }
      );
    }

    // OTP ভেরিফিকেশনের সময় auth.users তৈরি হয়ে থাকলে পাসওয়ার্ড ও মেটাডাটা আপডেট করুন
    const { data: updatedUser, error: updErr } =
      await admin.auth.admin.updateUserById(existingAuthUser.id, {
        password,
        email_confirm: emailVerified || Boolean(existingAuthUser.email_confirmed_at),
        user_metadata: {
          ...(existingAuthUser.user_metadata || {}),
          full_name: fullName,
          phone,
          whatsapp_number: whatsapp || "",
        },
      });

    if (updErr || !updatedUser.user) {
      return NextResponse.json(
        { error: updErr?.message || "অ্যাকাউন্ট পাসওয়ার্ড আপডেট করা যায়নি।" },
        { status: 400 }
      );
    }

    authUserId = updatedUser.user.id;
    reusedExistingAuthUser = true;
  } else {
    authUserId = authData.user.id;
  }

  const { error: profErr } = await admin.from("customer_profiles").upsert(
    {
      id: authUserId,
      full_name: fullName,
      email,
      phone,
      whatsapp_number: whatsapp,
      email_verified: emailVerified,
      whatsapp_verified: false,
      account_status: emailVerified ? "active" : "pending",
    },
    { onConflict: "id" }
  );

  if (profErr) {
    if (!reusedExistingAuthUser) {
      await admin.auth.admin.deleteUser(authUserId);
    }
    const isDuplicate = /duplicate|unique/i.test(profErr.message);
    return NextResponse.json(
      {
        error: isDuplicate
          ? "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট তৈরি করা আছে।"
          : `প্রোফাইল তৈরি করা যায়নি: ${profErr.message}`,
      },
      { status: isDuplicate ? 409 : 400 }
    );
  }

  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let otpSent = false;

  if (!emailVerified && supabaseUrl && anonKey) {
    const otpClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: otpErr } = await otpClient.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    otpSent = !otpErr;
  }

  return NextResponse.json(
    {
      ok: true,
      requires_otp: !emailVerified,
      otp_sent: otpSent,
      email,
    },
    { status: 201 }
  );
}
