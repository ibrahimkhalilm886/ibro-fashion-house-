import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

const otpStore = new Map<string, { code: string; expiresAt: number }>();

function normalizeBdPhoneToE164(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.startsWith("880") && digits.length >= 13) return digits;
  if (digits.startsWith("01") && digits.length === 11) return `880${digits}`;
  return digits;
}

function getSigningSecret(): string {
  return (
    process.env.OTP_SIGNING_SECRET ||
    crypto.createHash("sha256").update(process.env.WHATSAPP_ACCESS_TOKEN || "dev-secret").digest("hex")
  );
}

function signOtpToken(phone: string, code: string, expiresAt: number): string {
  const secret = getSigningSecret();
  const payload = `${phone}:${code}:${expiresAt}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}

function verifyOtpToken(token: string, phone: string, code: string): boolean {
  try {
    const secret = getSigningSecret();
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split(":");
    if (parts.length !== 4) return false;
    const [tokPhone, tokCode, expStr, sig] = parts;
    const expiresAt = Number(expStr);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;
    if (tokPhone !== phone || tokCode !== code) return false;

    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(`${tokPhone}:${tokCode}:${expiresAt}`)
      .digest("hex");

    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function sendViaMetaCloudApi(toPhone: string, otpCode: string) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const graphVersion = process.env.WHATSAPP_GRAPH_VERSION || "v26.0";
  const templateName = process.env.WHATSAPP_AUTH_TEMPLATE_NAME;
  const templateLang = process.env.WHATSAPP_AUTH_TEMPLATE_LANG || "en_US";
  const includeUrlButton = process.env.WHATSAPP_TEMPLATE_HAS_URL_BUTTON === "true";

  if (!phoneNumberId || !accessToken) {
    return {
      ok: false,
      error:
        "Vercel Environment Variables-এ WHATSAPP_PHONE_NUMBER_ID এবং WHATSAPP_ACCESS_TOKEN সেট করা নেই।",
    };
  }

  const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;

  const components: any[] = [
    {
      type: "body",
      parameters: [{ type: "text", text: otpCode }],
    },
  ];

  if (includeUrlButton) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: otpCode }],
    });
  }

  const payload = templateName
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toPhone,
        type: "template",
        template: {
          name: templateName,
          language: { code: templateLang },
          components,
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toPhone,
        type: "text",
        text: {
          preview_url: false,
          body: `IBRO Fashion House verification code: ${otpCode}. Valid for 5 minutes.`,
        },
      };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const metaCode = data?.error?.code ? ` (code ${data.error.code})` : "";
    return {
      ok: false,
      error:
        (data?.error?.message || "Meta WhatsApp Cloud API থেকে OTP পাঠানো যায়নি।") +
        metaCode,
    };
  }

  return { ok: true, messageId: data?.messages?.[0]?.id || null };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action;

    if (action === "send") {
      const normalizedPhone = normalizeBdPhoneToE164(
        String(body?.whatsapp_number || "").trim()
      );
      if (normalizedPhone.length < 11) {
        return NextResponse.json(
          { error: "সঠিক WhatsApp নম্বর দিন।" },
          { status: 400 }
        );
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = Date.now() + 5 * 60 * 1000;
      otpStore.set(normalizedPhone, { code, expiresAt });
      const otpToken = signOtpToken(normalizedPhone, code, expiresAt);

      const metaResult = await sendViaMetaCloudApi(normalizedPhone, code);
      if (!metaResult.ok) {
        return NextResponse.json({ error: metaResult.error }, { status: 400 });
      }

      return NextResponse.json({
        ok: true,
        otpToken,
        messageId: metaResult.messageId,
      });
    }

    if (action === "verify") {
      const normalizedPhone = normalizeBdPhoneToE164(
        String(body?.whatsapp_number || "").trim()
      );
      const code = String(body?.otp_code || "").trim();
      const otpToken = String(body?.otp_token || "").trim();

      const mem = otpStore.get(normalizedPhone);
      const validMem = Boolean(mem && mem.code === code && Date.now() <= mem.expiresAt);
      const validTok = otpToken ? verifyOtpToken(otpToken, normalizedPhone, code) : false;

      if (!validMem && !validTok) {
        return NextResponse.json(
          { error: "OTP সঠিক নয় অথবা মেয়াদ শেষ হয়ে গেছে।" },
          { status: 400 }
        );
      }

      otpStore.delete(normalizedPhone);
      return NextResponse.json({ ok: true, verified: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "OTP process failed" },
      { status: 500 }
    );
  }
}
