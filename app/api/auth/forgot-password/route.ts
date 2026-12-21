import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { checkRateLimit } from "@/lib/auth-guards";

export async function POST(req: NextRequest) {
  const { email } = await req.json();
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail) {
    return NextResponse.json({ error: "ইমেইল দিন।" }, { status: 400 });
  }

  const rl = await checkRateLimit({
    key: `reset:${cleanEmail}`,
    maxAttempts: 3,
    windowSeconds: 300,
    lockSeconds: 300,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "অতিরিক্ত অনুরোধ। ৫ মিনিট পর চেষ্টা করুন।" },
      { status: 429 }
    );
  }

  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_SITE_URL || "";
  const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo: `${origin}/reset-password`,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
