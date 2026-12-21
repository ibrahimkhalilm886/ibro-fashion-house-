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
    } finally {
      setLoading(false);
    }
  }

  const supportWhatsAppHref = buildWhatsAppLink(
    whatsappNumber || phone || "8801700000000",
    "Hello IBRO Fashion House, I need help with my account."
  );

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-[#E6DFD3] bg-white p-6 text-[#0F2537] shadow-sm">
      {msg ? (
        <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      ) : null}
      {err ? (
        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {err}
        </div>
      ) : null}

      {otpStep ? (
        <form onSubmit={handleVerifyOtp} className="space-y-3">
          <h3 className="text-base font-bold">Email OTP Verification</h3>
          <p className="text-xs text-[#5A6F78]">
            {email} — মেয়াদ: {Math.floor(otpSecondsLeft / 60)}:
            {String(otpSecondsLeft % 60).padStart(2, "0")}
          </p>
          <input
            required
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value)}
            placeholder="6-digit OTP"
            className="w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#0F2537] py-2.5 text-xs font-bold text-white"
          >
            {loading ? "Verifying..." : "Verify OTP"}
          </button>
        </form>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-[#FAF7F2] p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`rounded-full py-2 text-xs font-bold ${
                mode === "login" ? "bg-[#0F2537] text-white" : "text-[#0F2537]"
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`rounded-full py-2 text-xs font-bold ${
                mode === "register" ? "bg-[#0F2537] text-white" : "text-[#0F2537]"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2.5">
            {mode === "register" ? (
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
              />
            ) : null}

            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
            />

            {mode === "register" ? (
              <>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile Number (01XXXXXXXXX)"
                  className="w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
                />
                <input
                  required
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="WhatsApp Number"
                  className="w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
                />
              </>
            ) : null}

            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
            />

            {mode === "register" ? (
              <input
                required
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                className="w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
              />
            ) : null}

            {mode === "login" ? (
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-1.5">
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
                  className="font-bold text-[#0F2537] underline"
                >
                  Forgot Password?
                </button>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-[#0F2537] py-2.5 text-xs font-bold text-white"
            >
              {loading
                ? "Please wait..."
                : mode === "login"
                  ? "Login to Account"
                  : "Send Email OTP"}
            </button>
          </form>

          <div className="mt-4 text-center text-xs">
            <a
              href={supportWhatsAppHref}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-emerald-700 underline"
            >
              Need help? Chat on WhatsApp
            </a>
          </div>
        </>
      )}
    </div>
  );
}
export default AuthModalOrPage;

