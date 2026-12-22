"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buildWhatsAppLink } from "@/lib/phone";

function getBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

export type AuthCustomerProfile = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number?: string | null;
  email_verified?: boolean;
  whatsapp_verified?: boolean;
  account_status?: "pending" | "active" | "suspended";
};

interface AuthModalOrPageProps {
  onSuccess?: (profile: AuthCustomerProfile) => void;
  defaultMode?: "login" | "register";
  initialEmail?: string;
  resetNotice?: boolean;
}

function IconBadge({
  children,
  accent = "#9A7521",
}: {
  children: React.ReactNode;
  accent?: string;
}) {
  return (
    <span
      style={{
        width: 34,
        height: 34,
        minWidth: 34,
        borderRadius: 11,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        color: accent,
        background: "linear-gradient(145deg, #FFFDF7, #F1E6CE)",
        border: "1px solid rgba(180, 142, 48, 0.35)",
        boxShadow:
          "0 4px 10px -5px rgba(15, 37, 55, 0.25), inset 0 1px 0 #ffffff",
      }}
    >
      {children}
    </span>
  );
}

export function AuthModalOrPage({
  onSuccess,
  defaultMode = "login",
  initialEmail = "",
  resetNotice = false,
}: AuthModalOrPageProps) {
  const supabase = useMemo(() => getBrowserSupabase(), []);

  const [mode, setMode] = useState<"login" | "register">(defaultMode);
  const [rememberSession, setRememberSession] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(initialEmail.trim().toLowerCase());
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Register Email OTP States
  const [otpBoxOpen, setOtpBoxOpen] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verifiedEmailValue, setVerifiedEmailValue] = useState("");
  const [otpSessionTokens, setOtpSessionTokens] = useState<{
    access_token: string;
    refresh_token: string;
  } | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const lastAutoCheckedOtpRef = useRef("");

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(
    resetNotice
      ? "✅ পাসওয়ার্ড সফলভাবে আপডেট হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।"
      : ""
  );
  const [err, setErr] = useState("");

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail.trim().toLowerCase());
    }
  }, [initialEmail]);

  useEffect(() => {
    if (resetNotice) {
      setMsg("✅ পাসওয়ার্ড সফলভাবে আপডেট হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।");
    }
  }, [resetNotice]);

  useEffect(() => {
    const id = "ibro-auth-fonts-v4";
    if (typeof document !== "undefined" && !document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Hind+Siliguri:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    if (otpSecondsLeft <= 0) return;
    const timer = setInterval(() => setOtpSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [otpSecondsLeft]);

  function handleEmailChange(val: string) {
    setEmail(val);
    const normalized = val.trim().toLowerCase();
    if (emailVerified && normalized !== verifiedEmailValue) {
      setEmailVerified(false);
      setVerifiedEmailValue("");
      setOtpSessionTokens(null);
    }
  }

  async function hydrateAndFinish(authUserId: string) {
    if (!supabase) return;

    const { data: prof } = await supabase
      .from("customer_profiles")
      .select("*")
      .eq("id", authUserId)
      .maybeSingle();

    const { data: authData } = await supabase.auth.getUser();
    const profile: AuthCustomerProfile = {
      id: authUserId,
      full_name:
        prof?.full_name || authData.user?.user_metadata?.full_name || "Customer",
      email: prof?.email || authData.user?.email || email.trim().toLowerCase(),
      phone: prof?.phone || authData.user?.user_metadata?.phone || phone.trim(),
      whatsapp_number:
        prof?.whatsapp_number ||
        authData.user?.user_metadata?.whatsapp_number ||
        whatsappNumber.trim() ||
        null,
      email_verified: Boolean(prof?.email_verified ?? emailVerified),
      whatsapp_verified: Boolean(prof?.whatsapp_verified),
      account_status: prof?.account_status || "active",
    };

    onSuccess?.(profile);
  }

  async function handleSendEmailOtp() {
    setErr("");
    setMsg("");
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErr("আগে সঠিক Email Address লিখুন।");
      return;
    }

    setSendingOtp(true);
    try {
      let sent = false;
      const apiRes = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, purpose: "register" }),
      });

      if (apiRes.status !== 404) {
        const apiData = await apiRes.json().catch(() => ({}));
        if (!apiRes.ok) {
          setErr(apiData.error || "OTP পাঠানো যায়নি।");
          return;
        }
        sent = true;
      }

      if (!sent && supabase) {
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { shouldCreateUser: true },
        });
        if (error) {
          setErr(error.message || "OTP পাঠানো যায়নি।");
          return;
        }
      }

      setOtpBoxOpen(true);
      setOtpCode("");
      lastAutoCheckedOtpRef.current = "";
      setOtpSecondsLeft(300);
      setMsg(
        `📧 ${cleanEmail} ঠিকানায় OTP পাঠানো হয়েছে। নিচের ঘরে পুরো কোডটি দিন।`
      );
    } catch {
      setErr("OTP পাঠাতে নেটওয়ার্ক সমস্যা হয়েছে।");
    } finally {
      setSendingOtp(false);
    }
  }

  async function verifyOtpToken(code: string) {
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = code.replace(/\D/g, "").trim();
    if (!cleanEmail || !/^\d{6,12}$/.test(cleanToken)) {
      setErr("ইমেইলে আসা কোডটি সঠিকভাবে লিখুন (কমপক্ষে ৬ ডিজিট)।");
      return;
    }

    setVerifyingOtp(true);
    setErr("");
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, token: cleanToken }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok && supabase) {
        let { data: supaData, error: supaErr } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanToken,
          type: "email",
        });

        if (supaErr) {
          const retry = await supabase.auth.verifyOtp({
            email: cleanEmail,
            token: cleanToken,
            type: "signup",
          });
          supaData = retry.data;
          supaErr = retry.error;
        }

        if (supaErr) {
          setErr(data.error || supaErr.message || "OTP মেলেনি। আবার চেষ্টা করুন।");
          return;
        }
        if (supaData.session?.access_token && supaData.session?.refresh_token) {
          setOtpSessionTokens({
            access_token: supaData.session.access_token,
            refresh_token: supaData.session.refresh_token,
          });
        }
      } else if (!res.ok) {
        setErr(data.error || "OTP মেলেনি। আবার চেষ্টা করুন।");
        return;
      } else if (data.session?.access_token && data.session?.refresh_token) {
        setOtpSessionTokens({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }

      setEmailVerified(true);
      setVerifiedEmailValue(cleanEmail);
      setOtpBoxOpen(false);
      setMsg("✅ ইমেইল ভেরিফাই হয়েছে। এখন Create Account চাপুন।");
    } catch {
      setErr("OTP যাচাই করতে সমস্যা হয়েছে।");
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleOtpChange(val: string) {
    const digitsOnly = val.replace(/\D/g, "").slice(0, 12);
    setOtpCode(digitsOnly);
    if (
      digitsOnly.length >= 7 &&
      !verifyingOtp &&
      lastAutoCheckedOtpRef.current !== digitsOnly
    ) {
      lastAutoCheckedOtpRef.current = digitsOnly;
      await verifyOtpToken(digitsOnly);
    }
  }

  async function handleForgotPassword() {
    setErr("");
    setMsg("");
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErr("আগে সঠিক Email Address লিখুন।");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || "রিসেট কোড পাঠানো যায়নি।");
        return;
      }

      if (typeof window !== "undefined") {
        window.location.href = `/reset-password?email=${encodeURIComponent(
          cleanEmail
        )}&sent=1`;
      }
    } catch {
      setErr("রিসেট পেজে যেতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      if (mode === "register") {
        if (password !== confirmPassword) {
          setErr("Password ও Confirm Password মিলছে না।");
          return;
        }

        const isVerifiedForCurrentEmail =
          emailVerified && verifiedEmailValue === cleanEmail;

        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: cleanEmail,
            phone: phone.trim(),
            whatsapp_number: whatsappNumber.trim(),
            password,
            confirm_password: confirmPassword,
            email_verified: isVerifiedForCurrentEmail,
          }),
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 409) {
          setErr(
            data.error ||
              "এই ইমেইল বা নম্বর দিয়ে আগেই অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে Login করুন।"
          );
          return;
        }

        if (!res.ok) {
          setErr(data.error || "প্রোফাইল তৈরি করা যায়নি।");
          return;
        }

        const loginRes = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, password }),
        });
        const loginData = await loginRes.json().catch(() => ({}));

        if (
          loginRes.ok &&
          loginData.session?.access_token &&
          loginData.session?.refresh_token
        ) {
          if (supabase) {
            await supabase.auth.setSession({
              access_token: loginData.session.access_token,
              refresh_token: loginData.session.refresh_token,
            });
            if (loginData.session.user?.id) {
              await hydrateAndFinish(loginData.session.user.id);
            }
          }
          setMsg("✅ অ্যাকাউন্ট তৈরি ও ওপেন হয়েছে।");
          return;
        }

        if (otpSessionTokens && supabase) {
          await supabase.auth.setSession(otpSessionTokens);
          const { data: u } = await supabase.auth.getUser();
          if (u.user?.id) {
            await hydrateAndFinish(u.user.id);
          }
          setMsg("✅ অ্যাকাউন্ট তৈরি ও ওপেন হয়েছে।");
          return;
        }

        setOtpBoxOpen(true);
        setOtpSecondsLeft(300);
        setMsg("📧 অ্যাকাউন্ট তৈরি হয়েছে। ইমেইলের নিচে OTP দিয়ে ভেরিফাই করুন।");
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || "লগইন ব্যর্থ হয়েছে।");
        return;
      }

      if (data.session?.access_token && data.session?.refresh_token) {
        if (supabase) {
          await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          });
        }
        if (!rememberSession && typeof window !== "undefined") {
          window.sessionStorage.setItem("ibro_ephemeral_session", "1");
        }
        if (data.session.user?.id) {
          await hydrateAndFinish(data.session.user.id);
        }
      }

      setMsg("✅ লগইন সম্পন্ন হয়েছে।");
    } catch {
      setErr("নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }

  const supportWhatsAppHref = buildWhatsAppLink(
    whatsappNumber || phone || "8801700000000",
    "Hello IBRO Fashion House, I need help with my account."
  );

  const svgStyle: React.CSSProperties = {
    width: 17,
    height: 17,
    display: "block",
    flexShrink: 0,
  };

  const fieldRowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 11,
    padding: "9px 12px",
    borderRadius: 16,
    background: "linear-gradient(180deg, #FFFFFF 0%, #FAF5EA 100%)",
    border: "1px solid #DFD2B6",
    boxShadow:
      "inset 0 2px 4px rgba(15, 37, 55, 0.05), 0 8px 18px -14px rgba(15, 37, 55, 0.45)",
  };

  const inputStyle: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    border: 0,
    background: "transparent",
    outline: "none",
    fontSize: 13.5,
    fontWeight: 500,
    lineHeight: 1.4,
    color: "#0F2537",
  };

  const primaryBtnStyle: React.CSSProperties = {
    width: "100%",
    padding: "12.5px 18px",
    borderRadius: 16,
    border: "1px solid #D9B75A",
    cursor: "pointer",
    fontSize: 13.5,
    fontWeight: 700,
    letterSpacing: "0.02em",
    color: "#FBE8A6",
    background: "linear-gradient(180deg, #1B4161 0%, #0C1E2E 100%)",
    boxShadow: "0 14px 26px -12px rgba(15, 37, 55, 0.65), 0 4px 0 #07131D",
  };

  const isVerifiedForCurrent =
    emailVerified && verifiedEmailValue === email.trim().toLowerCase();

  return (
    <div
      style={{
        width: "100%",
        minHeight: "74vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "28px 16px",
        boxSizing: "border-box",
        fontFamily: "'Plus Jakarta Sans', 'Hind Siliguri', sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 540,
          borderRadius: 28,
          padding: "28px 24px",
          boxSizing: "border-box",
          background:
            "linear-gradient(165deg, #FFFDF8 0%, #FAF5EB 55%, #F0E6D1 100%)",
          border: "1.5px solid #E2D1AC",
          boxShadow:
            "0 30px 60px -24px rgba(15, 37, 55, 0.38), 0 8px 0 -3px #E6D7B7, 0 12px 0 -5px #0F2537, inset 0 1.5px 0 #FFFFFF",
          color: "#0F2537",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              padding: "5px 12px",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#8D6A1D",
              background: "#FFFFFF",
              border: "1px solid #E3D2AE",
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "#D4AF37",
                display: "inline-block",
              }}
            />
            IBRO Fashion House
          </div>

          <h2
            style={{
              margin: "10px 0 4px",
              fontSize: 25,
              lineHeight: 1.2,
              fontWeight: 700,
              fontFamily: "'Cinzel', 'Hind Siliguri', serif",
              color: "#0F2537",
            }}
          >
            {mode === "register" ? "Create Account" : "Member Login"}
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: "#586D77" }}>
            {mode === "register"
              ? "নতুন কাস্টমার প্রোফাইল, অর্ডার ট্র্যাকিং ও রিওয়ার্ডস"
              : "আপনার অ্যাকাউন্টে সাইন ইন করুন"}
          </p>
        </div>

        {msg ? (
          <div
            style={{
              marginBottom: 12,
              padding: "9px 12px",
              borderRadius: 12,
              fontSize: 12,
              fontWeight: 600,
              background: "#ECFDF5",
              color: "#065F46",
              border: "1px solid #A7F3D0",
            }}
          >
            {msg}
          </div>
        ) : null}

        {err ? (
          <div
            style={{
              marginBottom: 12,
              padding: "9px 12px",
              borderRadius: 12,
              fontSize: 12,
              fontWeight: 600,
              background: "#FEF2F2",
              color: "#991B1B",
              border: "1px solid #FECACA",
            }}
          >
            {err}
          </div>
        ) : null}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 6,
            padding: 5,
            borderRadius: 18,
            background: "#EAE0CA",
            boxShadow: "inset 0 2px 5px rgba(15, 37, 55, 0.14)",
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setErr("");
              setMsg("");
            }}
            style={{
              padding: "9.5px 12px",
              borderRadius: 13,
              border: 0,
              cursor: "pointer",
              fontSize: 12.5,
              fontWeight: 700,
              color: mode === "login" ? "#FBE8A6" : "#0F2537",
              background:
                mode === "login"
                  ? "linear-gradient(180deg, #1B4161 0%, #0F2537 100%)"
                  : "transparent",
            }}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setErr("");
              setMsg("");
            }}
            style={{
              padding: "9.5px 12px",
              borderRadius: 13,
              border: 0,
              cursor: "pointer",
              fontSize: 12.5,
              fontWeight: 700,
              color: mode === "register" ? "#FBE8A6" : "#0F2537",
              background:
                mode === "register"
                  ? "linear-gradient(180deg, #1B4161 0%, #0F2537 100%)"
                  : "transparent",
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 11 }}>
          {mode === "register" ? (
            <div style={fieldRowStyle}>
              <IconBadge>
                <svg
                  width={17}
                  height={17}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  style={svgStyle}
                >
                  <path d="M20 21a8 8 0 0 0-16 0" />
                  <circle cx="12" cy="8" r="4" />
                </svg>
              </IconBadge>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Customer Full Name"
                style={inputStyle}
              />
            </div>
          ) : null}

          <div style={fieldRowStyle}>
            <IconBadge>
              <svg
                width={17}
                height={17}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                style={svgStyle}
              >
                <rect x="3" y="5" width="18" height="14" rx="2.5" />
                <path d="m3 7 9 6 9-6" />
              </svg>
            </IconBadge>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => handleEmailChange(e.target.value)}
              placeholder="Email Address"
              style={inputStyle}
            />
            {mode === "register" ? (
              isVerifiedForCurrent ? (
                <span
                  style={{
                    padding: "4px 9px",
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    background: "#DCFCE7",
                    color: "#15803D",
                    border: "1px solid #86EFAC",
                    whiteSpace: "nowrap",
                  }}
                >
                  ✓ Verified Email
                </span>
              ) : (
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={() => void handleSendEmailOtp()}
                  style={{
                    padding: "5px 10px",
                    borderRadius: 10,
                    border: "1px solid #D4AF37",
                    background: "#0F2537",
                    color: "#FBE8A6",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {sendingOtp ? "Sending..." : "Verify"}
                </button>
              )
            ) : null}
          </div>

          {mode === "register" && otpBoxOpen && !isVerifiedForCurrent ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                padding: "9px 12px",
                borderRadius: 15,
                background: "#FFFDF6",
                border: "1px dashed #C9A23A",
              }}
            >
              <input
                inputMode="numeric"
                maxLength={12}
                value={otpCode}
                onChange={(e) => void handleOtpChange(e.target.value)}
                placeholder="Email OTP (6–12 digits)"
                style={{ ...inputStyle, letterSpacing: "0.22em", fontWeight: 700 }}
              />
              {otpSecondsLeft > 0 ? (
                <span style={{ fontSize: 11, fontWeight: 700, color: "#9A7521" }}>
                  {Math.floor(otpSecondsLeft / 60)}:
                  {String(otpSecondsLeft % 60).padStart(2, "0")}
                </span>
              ) : null}
              <button
                type="button"
                disabled={verifyingOtp || otpCode.replace(/\D/g, "").length < 6}
                onClick={() => void verifyOtpToken(otpCode)}
                style={{
                  padding: "6px 11px",
                  borderRadius: 10,
                  border: 0,
                  background: "#15803D",
                  color: "#FFFFFF",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {verifyingOtp ? "..." : "Verify"}
              </button>
            </div>
          ) : null}

          {mode === "register" ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 11,
              }}
            >
              <div style={fieldRowStyle}>
                <IconBadge>
                  <svg
                    width={17}
                    height={17}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    style={svgStyle}
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </IconBadge>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile (01XXXXXXXXX)"
                  style={inputStyle}
                />
              </div>

              <div style={fieldRowStyle}>
                <IconBadge accent="#15803D">
                  <svg
                    width={17}
                    height={17}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    style={svgStyle}
                  >
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                  </svg>
                </IconBadge>
                <input
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="WhatsApp (Optional)"
                  style={inputStyle}
                />
              </div>
            </div>
          ) : null}

          <div style={fieldRowStyle}>
            <IconBadge>
              <svg
                width={17}
                height={17}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                style={svgStyle}
              >
                <rect x="4" y="11" width="16" height="10" rx="2.5" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </IconBadge>
            <input
              required
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              style={inputStyle}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              style={{
                border: 0,
                background: "transparent",
                fontSize: 11,
                fontWeight: 700,
                color: "#0F2537",
                cursor: "pointer",
                padding: "2px 6px",
              }}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          {mode === "register" ? (
            <div style={fieldRowStyle}>
              <IconBadge>
                <svg
                  width={17}
                  height={17}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  style={svgStyle}
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </IconBadge>
              <input
                required
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                style={inputStyle}
              />
            </div>
          ) : null}

          {mode === "login" ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 12,
                padding: "2px 2px",
              }}
            >
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(e) => setRememberSession(e.target.checked)}
                />
                Remember Session
              </label>
              <button
                type="button"
                onClick={() => void handleForgotPassword()}
                style={{
                  border: 0,
                  background: "transparent",
                  fontWeight: 700,
                  color: "#0F2537",
                  textDecoration: "underline",
                  textDecorationColor: "#D4AF37",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                Forgot Password?
              </button>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            style={{ ...primaryBtnStyle, marginTop: 4 }}
          >
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Login to Account"
                : "Create Account"}
          </button>
        </form>

        <div
          style={{
            marginTop: 16,
            paddingTop: 12,
            borderTop: "1px solid #E6D7B7",
            textAlign: "center",
            fontSize: 12,
          }}
        >
          <a
            href={supportWhatsAppHref}
            target="_blank"
            rel="noreferrer"
            style={{
              color: "#15803D",
              fontWeight: 700,
              textDecoration: "underline",
            }}
          >
            Need help? Chat on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

export default AuthModalOrPage;
