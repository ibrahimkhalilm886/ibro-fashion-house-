import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing Supabase server environment variables");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSupportTelegramConfig() {
  const botToken =
    process.env.IBRO_SUPPORT_TG_BOT_TOKEN ||
    process.env.TELEGRAM_BOT_TOKEN ||
    "";
  const chatId =
    process.env.IBRO_SUPPORT_TG_CHAT_ID ||
    process.env.TELEGRAM_SUPPORT_GROUP_ID ||
    "";
  return { botToken: botToken.trim(), chatId: chatId.trim() };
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

function escapeMarkdown(input: string) {
  return input.replace(/([_*`\[])/g, "\\$1");
}

export async function GET(req: NextRequest) {
  const authUser = await getAuthUser(req);
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let admin: ReturnType<typeof getAdmin>;
  try {
    admin = getAdmin();
  } catch {
    return NextResponse.json(
      { error: "Supabase server configuration অনুপস্থিত।" },
      { status: 500 }
    );
  }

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
  )
    .trim()
    .toUpperCase();
  const email = (authUser.email || "").trim().toLowerCase();

  let admin: ReturnType<typeof getAdmin>;
  try {
    admin = getAdmin();
  } catch {
    return NextResponse.json(
      { error: "Supabase server configuration অনুপস্থিত।" },
      { status: 500 }
    );
  }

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

  const { botToken, chatId } = getSupportTelegramConfig();
  let telegramSent = false;

  if (botToken && chatId) {
    const tgText = [
      "💬 *IBRO Support Chat*",
      `🆔 Customer ID: \`${escapeMarkdown(customerCode)}\``,
      `📧 Email: ${escapeMarkdown(email || "N/A")}`,
      `📝 Message: ${escapeMarkdown(text)}`,
      "",
      `↩️ রিপ্লাই দিতে লিখুন: \`/reply ${escapeMarkdown(customerCode)} আপনার উত্তর\``,
    ].join("\n");

    try {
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
      );
      const tgData = await tgRes.json().catch(() => null);
      const tgMsgId = tgData?.result?.message_id;

      if (tgRes.ok && tgMsgId) {
        telegramSent = true;
        await admin
          .from("support_messages")
          .update({ telegram_message_id: tgMsgId })
          .eq("id", inserted.id);
      }
    } catch {
      telegramSent = false;
    }
  }

  return NextResponse.json({ message: inserted, telegramSent });
}
