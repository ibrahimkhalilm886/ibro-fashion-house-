import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";
import { normalizeBdPhone } from "@/lib/phone";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = await checkRateLimit({
    key: `reg:${ip}`,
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

  const body = await req.json();
  const fullName = String(body.full_name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const confirmPassword = String(body.confirm_password || "");
  const phone = normalizeBdPhone(String(body.phone || ""));
  const whatsapp = normalizeBdPhone(String(body.whatsapp_number || ""));

  if (!fullName || !email || !phone || !whatsapp || password.length < 8) {
    return NextResponse.json(
      { error: "সব বাধ্যতামূলক তথ্য ও সঠিক নম্বর দিন (পাসওয়ার্ড কমপক্ষে ৮ অক্ষর)।" },
      { status: 400 }
    );
  }

  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "Password ও Confirm Password মিলছে না।" },
      { status: 400 }
    );
  }

  const phoneDigits = phone.replace(/\D/g, "");
  const { data: existingPhones } = await admin
    .from("customer_profiles")
    .select("id, phone");

  if (existingPhones?.some((r) => String(r.phone || "").replace(/\D/g, "") === phoneDigits)) {
    return NextResponse.json(
      { error: "এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট রয়েছে।" },
      { status: 409 }
    );
  }

  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
    user_metadata: { full_name: fullName, phone, whatsapp_number: whatsapp },
  });

  if (authErr || !authData.user) {
    return NextResponse.json(
      { error: authErr?.message || "রেজিস্ট্রেশন ব্যর্থ হয়েছে।" },
      { status: 400 }
    );
  }

  const { error: profErr } = await admin.from("customer_profiles").insert({
    id: authData.user.id,
    full_name: fullName,
    email,
    phone,
    whatsapp_number: whatsapp,
    email_verified: false,
    whatsapp_verified: false,
    account_status: "pending",
  });

  if (profErr) {
    await admin.auth.admin.deleteUser(authData.user.id);
    return NextResponse.json(
      { error: "প্রোফাইল তৈরি করা যায়নি।" },
      { status: 400 }
    );
  }

  const otpClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  await otpClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });

  return NextResponse.json(
    { ok: true, requires_otp: true, email },
    { status: 201 }
  );
}
