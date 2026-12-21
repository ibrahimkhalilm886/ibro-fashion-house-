"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { buildWhatsAppLink } from "@/lib/auth-guards";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export function useCustomerAuthHandlers() {
  const [otpStep, setOtpStep] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [pendingEmail, setPendingEmail] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (otpSecondsLeft <= 0) return;
    const t = setInterval(() => setOtpSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [otpSecondsLeft]);

  async function handleRegister(payload: {
    full_name: string;
    email: string;
    phone: string;
    whatsapp_number: string;
    password: string;
    confirm_password: string;
  }) {
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "রেজিস্ট্রেশন ব্যর্থ হয়েছে।");
        return;
      }
      setPendingEmail(payload.email.trim().toLowerCase());
      setOtpStep(true);
      setOtpSecondsLeft(300);
      setStatusMsg("ইমেইলে ৬ ডিজিটের OTP পাঠানো হয়েছে (৫ মিনিট মেয়াদ)।");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(token: string) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail, token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "OTP ভেরিফাই করা যায়নি।");
        return false;
      }
      if (data.session?.access_token && data.session?.refresh_token) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }
      setOtpStep(false);
      setStatusMsg("ইমেইল ভেরিফাই হয়েছে। অ্যাকাউন্ট Active!");
      return true;
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(email: string, password: string, rememberSession: boolean) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "লগইন ব্যর্থ হয়েছে।");
        return false;
      }
      if (data.session?.access_token && data.session?.refresh_token) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
        if (!rememberSession && typeof window !== "undefined") {
          window.sessionStorage.setItem("ibro_ephemeral_session", "1");
        }
      }
      return true;
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword(email: string) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "রিসেট ইমেইল পাঠানো যায়নি।");
        return;
      }
      setStatusMsg("পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হয়েছে।");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("ibro_ephemeral_session");
    }
  }

  return {
    otpStep,
    otpSecondsLeft,
    pendingEmail,
    statusMsg,
    errorMsg,
    loading,
    handleRegister,
    handleVerifyOtp,
    handleLogin,
    handleForgotPassword,
    handleLogout,
    buildWhatsAppLink,
  };
}
