import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase env");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function getAuthUser(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;

  const client = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await client.auth.getUser(token);
  return data.user || null;
}

export async function GET(req: NextRequest) {
  const authUser = await getAuthUser(req);
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = getAdmin();
  const { data, error } = await admin
    .from("support_messages")
    .select("id, customer_id, customer_code, sender, message, created_at")
    .eq("customer_id", authUser.id)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ messages: data || [] });
}

export async function POST(req: NextRequest) {
  const authUser = await getAuthUser(req);
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    message?: string;
    customerCode?: string;
  };
  const text = String(body.message || "").trim();
  if (!text) {
    return NextResponse.json({ error: "মেসেজ লিখুন।" }, { status: 400 });
  }

  const customerCode = String(
    body.customerCode || `IBRO-${authUser.id.slice(0, 6).toUpperCase()}`
  ).trim();
  const email = (authUser.email || "").toLowerCase();

  const admin = getAdmin();
  const { data: inserted, error } = await admin
    .from("support_messages")
    .insert({
      customer_id: authUser.id,
      customer_code: customerCode,
      customer_email: email,
      sender: "customer",
      message: text,
    })
    .select("id, customer_id, customer_code, sender, message, created_at")
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { error: error?.message || "মেসেজ সেভ করা যায়নি।" },
      { status: 500 }
    );
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_SUPPORT_GROUP_ID;

  if (botToken && chatId) {
    const tgText = [
      "💬 *IBRO Support Chat*",
      `🆔 Customer ID: \`${customerCode}\``,
      `📧 Email: ${email || "N/A"}`,
      `📝 Message: ${text}`,
      "",
      `↩️ রিপ্লাই দিতে লিখুন: \`/reply ${customerCode} আপনার উত্তর\``,
    ].join("\n");

    const tgRes = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: tgText,
          parse_mode: "Markdown",
        }),
      }
    ).catch(() => null);

    const tgData = await tgRes?.json().catch(() => null);
    const tgMsgId = tgData?.result?.message_id;
    if (tgMsgId) {
      await admin
        .from("support_messages")
        .update({ telegram_message_id: tgMsgId })
        .eq("id", inserted.id);
    }
  }

  return NextResponse.json({ message: inserted });
}
