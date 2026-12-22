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

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const headerSecret = req.headers.get("x-telegram-bot-api-secret-token");
    if (headerSecret !== secret) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
  }

  const update = (await req.json().catch(() => ({}))) as {
    message?: {
      message_id?: number;
      chat?: { id?: number | string };
      text?: string;
      reply_to_message?: { message_id?: number; text?: string };
    };
  };

  const msg = update.message;
  const rawText = String(msg?.text || "").trim();
  const groupId = process.env.TELEGRAM_SUPPORT_GROUP_ID;

  if (!msg || !rawText) return NextResponse.json({ ok: true });
  if (groupId && String(msg.chat?.id) !== String(groupId)) {
    return NextResponse.json({ ok: true });
  }

  const admin = getAdmin();
  let targetCode = "";
  let replyBody = "";

  // ১. কমান্ড ফরম্যাট: /reply IBRO-123456 ধন্যবাদ, আপনার পার্সেল আজ বের হবে।
  const cmdMatch = rawText.match(/^\/reply(?:@\w+)?\s+(IBRO-[A-Z0-9_-]+)\s+([\s\S]+)$/i);
  if (cmdMatch) {
    targetCode = cmdMatch[1].toUpperCase();
    replyBody = cmdMatch[2].trim();
  } else if (msg.reply_to_message?.message_id) {
    // ২. Telegram-এ সরাসরি কাস্টমারের মেসেজে Reply করলে telegram_message_id দিয়ে strict match
    const { data: parent } = await admin
      .from("support_messages")
      .select("customer_code")
      .eq("telegram_message_id", msg.reply_to_message.message_id)
      .maybeSingle();

    if (parent?.customer_code) {
      targetCode = String(parent.customer_code).toUpperCase();
      replyBody = rawText;
    } else if (msg.reply_to_message.text) {
      const codeMatch = msg.reply_to_message.text.match(/IBRO-[A-Z0-9_-]+/i);
      if (codeMatch) {
        targetCode = codeMatch[0].toUpperCase();
        replyBody = rawText;
      }
    }
  }

  if (!targetCode || !replyBody) {
    return NextResponse.json({ ok: true });
  }

  const { data: latestCustomerMsg } = await admin
    .from("support_messages")
    .select("customer_id, customer_email")
    .eq("customer_code", targetCode)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latestCustomerMsg?.customer_id) {
    return NextResponse.json({ ok: true });
  }

  await admin.from("support_messages").insert({
    customer_id: latestCustomerMsg.customer_id,
    customer_code: targetCode,
    customer_email: latestCustomerMsg.customer_email,
    sender: "agent",
    message: replyBody,
  });

  await admin.from("customer_notifications").insert({
    customer_id: latestCustomerMsg.customer_id,
    type: "support_reply",
    title: "Support Team Reply",
    body: replyBody,
    is_read: false,
  });

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (botToken && msg.chat?.id) {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: msg.chat.id,
        reply_to_message_id: msg.message_id,
        text: `✅ রিপ্লাই শুধু \`${targetCode}\` প্রোফাইলে পাঠানো হয়েছে।`,
        parse_mode: "Markdown",
      }),
    }).catch(() => null);
  }

  return NextResponse.json({ ok: true });
}
