"use client";

import React, { useEffect, useMemo, useState } from "react";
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
}

function UserIcon() {
  return (
    <svg className="h-4 w-4 text-[#9A7B2C]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M20 21a8 8 0 0 0-16 0" />
      <circle cx="12" cy="8" r="4" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg className="h-4 w-4 text-[#9A7B2C]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg className="h-4 w-4 text-[#9A7B2C]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg className="h-4 w-4 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg className="h-4 w-4 text-[#9A7B2C]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="4" y="11" width="16" height="10" rx="2.5" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function ShieldKeyIcon() {
  return (
    <svg className="h-4 w-4 text-emerald-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <circle cx="12" cy="11" r="2" />
    </svg>
  );
}

export function AuthModalOrPage({
  onSuccess,
  defaultMode = "login",
}: AuthModalOrPageProps) {
  const supabase = useMemo(() => getBrowserSupabase(), []);

  const [mode, setMode] = useState<"login" | "register">(defaultMode);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [rememberSession, setRememberSession] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    const id = "ibro-auth-fonts";
    if (typeof document !== "undefined" && !document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@500;600;700&family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    if (otpSecondsLeft <= 0) return;
    const timer = setInterval(() => setOtpSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [otpSecondsLeft]);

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
        whatsappNumber.trim(),
      email_verified: Boolean(prof?.email_verified),
      whatsapp_verified: Boolean(prof?.whatsapp_verified),
      account_status: prof?.account_status || "active",
    };

    onSuccess?.(profile);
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

        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: cleanEmail,
            phone: phone.trim(),
            whatsapp_number: (whatsappNumber || phone).trim(),
            password,
            confirm_password: confirmPassword,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErr(data.error || "রেজিস্ট্রেশন ব্যর্থ হয়েছে।");
          return;
        }

        setOtpStep(true);
        setOtpSecondsLeft(300);
        setMsg("📧 ইমেইলে ৬ ডিজিটের OTP পাঠানো হয়েছে (৫ মিনিট মেয়াদ)।");
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json();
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

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          token: otpCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "OTP যাচাই করা যায়নি।");
        return;
      }

      if (data.session?.access_token && data.session?.refresh_token) {
        if (supabase) {
          await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          });
        }
        if (data.session.user?.id) {
          await hydrateAndFinish(data.session.user.id);
        }
      }

      setOtpStep(false);
      setOtpCode("");
      setMsg("✅ ইমেইল ভেরিফাই হয়েছে। অ্যাকাউন্ট Active!");
    } catch {
      setErr("OTP যাচাই করতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    setErr("");
    setMsg("");
    if (!email.trim()) {
      setErr("আগে Email Address লিখুন।");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "রিসেট লিংক পাঠানো যায়নি।");
        return;
      }
      setMsg("📩 পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হয়েছে।");
    } catch {
      setErr("রিসেট লিংক পাঠাতে সমস্যা হয়েছে।");
    } finally {
      setLoading(false);
    }
  }

  const supportWhatsAppHref = buildWhatsAppLink(
    whatsappNumber || phone || "8801700000000",
    "Hello IBRO Fashion House, I need help with my account."
  );

  const inputShellClass =
    "group flex items-center gap-3 rounded-2xl border border-[#DFD3BE] bg-gradient-to-b from-white to-[#FAF6EE] px-4 py-3 shadow-[inset_0_2px_4px_rgba(15,37,55,0.04),0_6px_14px_-10px_rgba(15,37,55,0.35)] transition-all focus-within:-translate-y-0.5 focus-within:border-[#D4AF37] focus-within:ring-4 focus-within:ring-[#D4AF37]/15";

  return (
    <div
      className="relative mx-auto my-6 w-full max-w-xl"
      style={{ fontFamily: "'Plus Jakarta Sans', 'Hind Siliguri', sans-serif" }}
    >
      <div className="pointer-events-none absolute -inset-2 rounded-[34px] bg-gradient-to-br from-[#D4AF37]/30 via-transparent to-[#0F2537]/20 blur-xl" />

      <div className="relative overflow-hidden rounded-[30px] border border-[#E6DAC3] bg-gradient-to-b from-[#FFFEFA] via-[#FAF7F0] to-[#F3ECE0] p-6 text-[#0F2537] shadow-[0_28px_60px_-22px_rgba(15,37,55,0.38),0_2px_0_rgba(255,255,255,0.9)_inset] sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-[#E2D3B2] bg-white px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#8C6A1E] uppercase shadow-sm">
            <span className="h-2 w-2 rounded-full bg-[#D4AF37]" />
            IBRO Fashion House
          </div>
          <h2
            className="text-2xl font-bold tracking-tight text-[#0F2537] sm:text-3xl"
            style={{ fontFamily: "'Playfair Display', 'Hind Siliguri', serif" }}
          >
            {otpStep
              ? "Verify Your Email"
              : mode === "register"
                ? "Create Member Account"
                : "Welcome Back"}
          </h2>
          <p className="mt-1 text-xs text-[#5B707A] sm:text-sm">
            {otpStep
              ? "৬ ডিজিটের কোড দিয়ে অ্যাকাউন্ট সক্রিয় করুন"
              : mode === "register"
                ? "অর্ডার ট্র্যাকিং, লয়্যালটি পয়েন্ট ও দ্রুত চেকআউটের জন্য যুক্ত হোন"
                : "আপনার অ্যাকাউন্টে প্রবেশ করুন"}
          </p>
        </div>

        {msg ? (
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-semibold text-emerald-900 shadow-sm">
            {msg}
          </div>
        ) : null}
        {err ? (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs font-semibold text-rose-800 shadow-sm">
            {err}
          </div>
        ) : null}

        {otpStep ? (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="rounded-2xl border border-[#E6DAC3] bg-white/80 p-3.5 text-xs text-[#4C616B]">
              <strong className="text-[#0F2537]">{email}</strong> — মেয়াদ:{" "}
              <span className="font-bold text-[#9A7B2C]">
                {Math.floor(otpSecondsLeft / 60)}:
                {String(otpSecondsLeft % 60).padStart(2, "0")}
              </span>
            </div>

            <div className={inputShellClass}>
              <ShieldKeyIcon />
              <input
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="Enter 6-digit OTP"
                className="w-full bg-transparent text-sm font-semibold tracking-[0.25em] text-[#0F2537] outline-none placeholder:tracking-normal placeholder:font-normal placeholder:text-[#8A9AA3]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-gradient-to-b from-[#173854] to-[#0B1B29] py-3.5 text-sm font-bold text-[#F6E29E] shadow-[0_12px_24px_-10px_rgba(15,37,55,0.65),0_1px_0_rgba(255,255,255,0.22)_inset] transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60"
            >
              {loading ? "Verifying..." : "Verify OTP & Activate"}
            </button>
          </form>
        ) : (
          <>
            <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E3D7C1] bg-[#EFE8DA] p-1.5 shadow-inner">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`rounded-xl py-2.5 text-xs font-bold transition-all sm:text-sm ${
                  mode === "login"
                    ? "bg-gradient-to-b from-[#173854] to-[#0F2537] text-[#F6E29E] shadow-[0_6px_14px_-4px_rgba(15,37,55,0.55)]"
                    : "text-[#0F2537]/80 hover:text-[#0F2537]"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`rounded-xl py-2.5 text-xs font-bold transition-all sm:text-sm ${
                  mode === "register"
                    ? "bg-gradient-to-b from-[#173854] to-[#0F2537] text-[#F6E29E] shadow-[0_6px_14px_-4px_rgba(15,37,55,0.55)]"
                    : "text-[#0F2537]/80 hover:text-[#0F2537]"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" ? (
                <div className={inputShellClass}>
                  <UserIcon />
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name (Customer)"
                    className="w-full bg-transparent text-sm text-[#0F2537] outline-none placeholder:text-[#8A9AA3]"
                  />
                </div>
              ) : null}

              <div className={inputShellClass}>
                <MailIcon />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full bg-transparent text-sm text-[#0F2537] outline-none placeholder:text-[#8A9AA3]"
                />
              </div>

              {mode === "register" ? (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className={inputShellClass}>
                    <PhoneIcon />
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Mobile (01XXXXXXXXX)"
                      className="w-full bg-transparent text-sm text-[#0F2537] outline-none placeholder:text-[#8A9AA3]"
                    />
                  </div>
                  <div className={inputShellClass}>
                    <WhatsAppIcon />
                    <input
                      required
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="WhatsApp Number"
                      className="w-full bg-transparent text-sm text-[#0F2537] outline-none placeholder:text-[#8A9AA3]"
                    />
                  </div>
                </div>
              ) : null}

              <div className={inputShellClass}>
                <LockIcon />
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 8 chars)"
                  className="w-full bg-transparent text-sm text-[#0F2537] outline-none placeholder:text-[#8A9AA3]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-[11px] font-bold text-[#6B7E87] hover:text-[#0F2537]"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              {mode === "register" ? (
                <div className={inputShellClass}>
                  <LockIcon />
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm Password"
                    className="w-full bg-transparent text-sm text-[#0F2537] outline-none placeholder:text-[#8A9AA3]"
                  />
                </div>
              ) : null}

              {mode === "login" ? (
                <div className="flex items-center justify-between pt-0.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#4C616B]">
                    <input
                      type="checkbox"
                      checked={rememberSession}
                      onChange={(e) => setRememberSession(e.target.checked)}
                      className="accent-[#0F2537]"
                    />
                    Remember Session
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleForgotPassword()}
                    className="font-bold text-[#0F2537] underline decoration-[#D4AF37] underline-offset-4"
                  >
                    Forgot Password?
                  </button>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 w-full rounded-2xl bg-gradient-to-b from-[#173854] to-[#0B1B29] py-3.5 text-sm font-bold text-[#F6E29E] shadow-[0_14px_26px_-10px_rgba(15,37,55,0.68),0_1px_0_rgba(255,255,255,0.24)_inset] transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60"
              >
                {loading
                  ? "Please wait..."
                  : mode === "login"
                    ? "Login to Account"
                    : "Send Email OTP"}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-center gap-2 border-t border-[#E8DEC9] pt-4 text-xs">
              <WhatsAppIcon />
              <a
                href={supportWhatsAppHref}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-emerald-800 underline underline-offset-4"
              >
                Need help? Chat on WhatsApp
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default AuthModalOrPage;
