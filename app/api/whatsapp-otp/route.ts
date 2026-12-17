import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

const otpStore = new Map<string, { code: string; expiresAt: number }>();

function signOtpToken(phone: string, code: string, expiresAt: number): string {
  const secret =
    process.env.OTP_SIGNING_SECRET || "ibro-fashion-house-otp-secret";
  const payload = `${phone}:${code}:${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}

function verifyOtpToken(token: string, phone: string, code: string): boolean {
  try {
    const secret =
      process.env.OTP_SIGNING_SECRET || "ibro-fashion-house-otp-secret";
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split(":");
    if (parts.length !== 4) return false;
    const [tokPhone, tokCode, expStr, sig] = parts;
    const expiresAt = Number(expStr);
    if (Date.now() > expiresAt) return false;
    if (tokPhone !== phone || tokCode !== code) return false;

    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(`${tokPhone}:${tokCode}:${expiresAt}`)
      .digest("hex");
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action;

    if (action === "send") {
      const rawPhone = String(body?.whatsapp_number || "").trim();
      const digits = rawPhone.replace(/[^0-9]/g, "");
      if (digits.length < 10) {
        return NextResponse.json(
          { error: "সঠিক WhatsApp নম্বর দিন।" },
          { status: 400 }
        );
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = Date.now() + 5 * 60 * 1000;
      otpStore.set(digits, { code, expiresAt });
      const otpToken = signOtpToken(digits, code, expiresAt);

      const webhookUrl = process.env.WHATSAPP_OTP_WEBHOOK_URL;
      if (webhookUrl) {
        const waRes = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: digits,
            message: `IBRO Fashion House WhatsApp OTP: ${code} (Valid for 5 minutes)`,
          }),
        }).catch(() => null);

        if (!waRes || !waRes.ok) {
          return NextResponse.json(
            {
              error:
                "এই নম্বরে WhatsApp OTP পাঠানো যায়নি। নম্বরটি WhatsApp-এ সক্রিয় কি না যাচাই করুন।",
            },
            { status: 400 }
          );
        }
      }

      return NextResponse.json({
        ok: true,
        otpToken,
        sentViaGateway: Boolean(webhookUrl),
      });
    }

    if (action === "verify") {
      const rawPhone = String(body?.whatsapp_number || "").trim();
      const digits = rawPhone.replace(/[^0-9]/g, "");
      const code = String(body?.otp_code || "").trim();
      const otpToken = String(body?.otp_token || "").trim();

      const mem = otpStore.get(digits);
      const validMem =
        mem && mem.code === code && Date.now() <= mem.expiresAt;
      const validTok = otpToken
        ? verifyOtpToken(otpToken, digits, code)
        : false;

      if (!validMem && !validTok) {
        return NextResponse.json(
          { error: "OTP সঠিক নয় অথবা মেয়াদ শেষ হয়ে গেছে।" },
          { status: 400 }
        );
      }

      otpStore.delete(digits);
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
