import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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
  const botToken = (
    process.env.IBRO_SUPPORT_TG_BOT_TOKEN ||
    process.env.TELEGRAM_BOT_TOKEN ||
    ""
  ).trim();
  const chatId = (
    process.env.IBRO_SUPPORT_TG_CHAT_ID ||
    process.env.TELEGRAM_SUPPORT_GROUP_ID ||
    ""
  ).trim();
  const secret = (
    process.env.IBRO_SUPPORT_TG_SECRET ||
    process.env.TELEGRAM_WEBHOOK_SECRET ||
    ""
  ).trim();

  return { botToken, chatId, secret };
}

function extractCustomerCode(text?: string): string {
  if (!text) return "";
  const match = text.match(/\bIBRO-[A-Z0-9_-]+\b/i);
  return match ? match[0].toUpperCase() : "";
}

export async function GET() {
  const { botToken, chatId, secret } = getSupportTelegramConfig();
  return NextResponse.json({
    ok: true,
    configured: Boolean(botToken),
    groupIdSet: Boolean(chatId),
    secretSet: Boolean(secret),
  });
}

export async function POST(req: NextRequest) {
  const { botToken, chatId: configuredGroupId, secret } =
    getSupportTelegramConfig();

  if (secret) {
    const headerSecret = (
      req.headers.get("x-telegram-bot-api-secret-token") || ""
    ).trim();
    if (headerSecret && headerSecret !== secret) {
      return NextResponse.json(
        { ok: false, error: "Invalid webhook secret" },
        { status: 401 }
      );
    }
  }

  let update: {
    message?: {
      message_id?: number;
      from?: { is_bot?: boolean };
      chat?: { id?: number | string };
      text?: string;
      reply_to_message?: { message_id?: number; text?: string };
    };
  };

  try {
    update = (await req.json()) as typeof update;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const msg = update.message;
  if (!msg || msg.from?.is_bot) {
    return NextResponse.json({ ok: true });
  }

  const rawText = String(msg.text || "").trim();
  const incomingChatId = String(msg.chat?.id ?? "").trim();

  if (!rawText || !incomingChatId) {
    return NextResponse.json({ ok: true });
  }

  if (configuredGroupId && incomingChatId !== configuredGroupId) {
    return NextResponse.json({ ok: true, ignored: "chat_mismatch" });
  }

  let admin: ReturnType<typeof getAdmin>;
  try {
    admin = getAdmin();
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  let targetCode = "";
  let replyBody = "";

  // ১. কমান্ড ফরম্যাট: /reply IBRO-XXXXXX আপনার উত্তর (single/multi-line)
  const cmdMatch = rawText.match(
    /^\/reply(?:@\w+)?[\s\n]+(IBRO-[A-Z0-9_-]+)[\s\n]+([\s\S]+)$/i
  );

  if (cmdMatch) {
    targetCode = cmdMatch[1].toUpperCase();
    replyBody = cmdMatch[2].trim();
  } else if (msg.reply_to_message?.message_id) {
    // ২. গ্রুপে সরাসরি কাস্টমারের মেসেজে Reply করলে telegram_message_id দিয়ে strict match
    const { data: parent } = await admin
      .from("support_messages")
      .select("customer_code, customer_id, customer_email")
      .eq("telegram_message_id", msg.reply_to_message.message_id)
      .maybeSingle();

    if (parent?.customer_code) {
      targetCode = String(parent.customer_code).toUpperCase();
      replyBody = rawText;
    } else {
      const codeFromText = extractCustomerCode(msg.reply_to_message.text);
      if (codeFromText) {
        targetCode = codeFromText;
        replyBody = rawText;
      }
    }
  }

  if (!targetCode || !replyBody) {
    return NextResponse.json({ ok: true });
  }

  let customerId = "";
  let customerEmail = "";

  const { data: latestCustomerMsg } = await admin
    .from("support_messages")
    .select("customer_id, customer_email")
    .ilike("customer_code", targetCode)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestCustomerMsg?.customer_id) {
    customerId = String(latestCustomerMsg.customer_id);
    customerEmail = String(latestCustomerMsg.customer_email || "");
  } else {
    // Fallback: support_messages-এ না থাকলে customer_profiles থেকে খোঁজা
    const { data: profile } = await admin
      .from("customer_profiles")
      .select("id, email")
      .ilike("customer_code", targetCode)
      .maybeSingle();
    if (profile?.id) {
      customerId = String(profile.id);
      customerEmail = String(profile.email || "");
    }
  }

  if (!customerId) {
    if (botToken && msg.message_id) {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: incomingChatId,
          reply_to_message_id: msg.message_id,
          text: `⚠️ ${targetCode} আইডির কোনো কাস্টমার প্রোফাইল/মেসেজ পাওয়া যায়নি।`,
        }),
      }).catch(() => null);
    }
    return NextResponse.json({ ok: true });
  }

  const { error: insertErr } = await admin.from("support_messages").insert({
    customer_id: customerId,
    customer_code: targetCode,
    customer_email: customerEmail || null,
    sender: "agent",
    message: replyBody,
    telegram_message_id: msg.message_id ?? null,
  });

  if (insertErr) {
    return NextResponse.json(
      { ok: false, error: insertErr.message },
      { status: 500 }
    );
  }

  try {
    await admin.from("customer_notifications").insert({
      customer_id: customerId,
      type: "support_reply",
      title: "Support Team Reply",
      body: replyBody,
      is_read: false,
    });
  } catch {
    // Notification insert ব্যর্থ হলেও মূল support reply যেন আটকে না যায়
  }

  if (botToken && msg.message_id) {
    try {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: incomingChatId,
          reply_to_message_id: msg.message_id,
          text: `✅ রিপ্লাই শুধু ${targetCode} প্রোফাইলে পাঠানো হয়েছে।`,
        }),
      });
    } catch {
      // Telegram confirmation ব্যর্থ হলেও webhook 200 OK ফেরত দেবে
    }
  }

  return NextResponse.json({ ok: true });
}
