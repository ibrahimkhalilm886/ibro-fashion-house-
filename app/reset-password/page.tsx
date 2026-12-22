"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function getBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => getBrowserSupabase(), []);

  const [email, setEmail] = useState(
    (searchParams.get("email") || "").trim().toLowerCase()
  );
  const [otpCode, setOtpCode] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function handleResendCode() {
    setErr("");
    setMsg("");
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErr("আগে সঠিক Email Address লিখুন।");
      return;
    }

    setSendingOtp(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || "কোড পাঠানো যায়নি।");
        return;
      }
      setOtpVerified(false);
      setMsg(`📩 ${cleanEmail} ঠিকানায় নতুন রিসেট কোড পাঠানো হয়েছে।`);
    } catch {
      setErr("নেটওয়ার্ক সমস্যা হয়েছে।");
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = otpCode.replace(/\D/g, "").trim();

    if (!cleanEmail || !/^\d{6,12}$/.test(cleanToken)) {
      setErr("ইমেইলে আসা ৬–১২ ডিজিটের কোডটি দিন।");
      return;
    }

    setVerifyingOtp(true);
    try {
      if (supabase) {
        let { error } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanToken,
          type: "recovery",
        });

        if (error) {
          const retry = await supabase.auth.verifyOtp({
            email: cleanEmail,
            token: cleanToken,
            type: "email",
          });
          error = retry.error;
        }

        if (error) {
          setErr(error.message || "OTP সঠিক নয় বা মেয়াদ শেষ।");
          return;
        }
      } else {
        const res = await fetch("/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, token: cleanToken }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErr(data.error || "OTP ভেরিফাই করা যায়নি।");
          return;
        }
      }

      setOtpVerified(true);
      setMsg("✅ ইমেইল ভেরিফাই হয়েছে। এখন New Password ও Confirm Password সেট করুন।");
    } catch {
      setErr("OTP যাচাই করতে সমস্যা হয়েছে।");
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");

    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = otpCode.replace(/\D/g, "").trim();

    if (newPassword.length < 8) {
      setErr("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr("New Password ও Confirm Password মিলছে না।");
      return;
    }

    setSaving(true);
    try {
      let updated = false;
      if (supabase) {
        const { error: updErr } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (!updErr) {
          updated = true;
          await supabase.auth.signOut();
        }
      }

      if (!updated) {
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: cleanEmail,
            token: cleanToken,
            password: newPassword,
            confirm_password: confirmPassword,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErr(data.error || "পাসওয়ার্ড সেভ করা যায়নি।");
          return;
        }
      }

      setMsg("✅ পাসওয়ার্ড সেভ হয়েছে। লগইন পেজে নেওয়া হচ্ছে...");
      router.push(`/account?email=${encodeURIComponent(cleanEmail)}&reset=1`);
    } catch {
      setErr("পাসওয়ার্ড আপডেট করতে সমস্যা হয়েছে।");
    } finally {
      setSaving(false);
    }
  }

  const cardStyle: React.CSSProperties = {
    width: "100%",
    maxWidth: 520,
    borderRadius: 28,
    padding: "28px 24px",
    background:
      "linear-gradient(165deg, #FFFDF8 0%, #FAF5EB 55%, #F0E6D1 100%)",
    border: "1.5px solid #E2D1AC",
    boxShadow:
      "0 30px 60px -24px rgba(15, 37, 55, 0.38), 0 8px 0 -3px #E6D7B7, 0 12px 0 -5px #0F2537",
    color: "#0F2537",
  };

  const rowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 12px",
    borderRadius: 16,
    background: "linear-gradient(180deg, #FFFFFF 0%, #FAF5EA 100%)",
    border: "1px solid #DFD2B6",
  };

  const inputStyle: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    border: 0,
    background: "transparent",
    outline: "none",
    fontSize: 13.5,
    fontWeight: 500,
    color: "#0F2537",
  };

  return (
    <div
      style={{
        minHeight: "80vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        fontFamily: "'Plus Jakarta Sans', 'Hind Siliguri', sans-serif",
      }}
    >
      <div style={cardStyle}>
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <div
            style={{
              display: "inline-block",
              padding: "4px 12px",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: "0.1em",
              color: "#8D6A1D",
              background: "#FFFFFF",
              border: "1px solid #E3D2AE",
            }}
          >
            IBRO Fashion House
          </div>
          <h2 style={{ margin: "10px 0 4px", fontSize: 24, fontWeight: 700 }}>
            Reset Password
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: "#586D77" }}>
            ইমেইলের কোড ভেরিফাই করে নতুন পাসওয়ার্ড সেট করুন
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

        <div style={{ display: "grid", gap: 11 }}>
          <div style={rowStyle}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              style={inputStyle}
            />
            <button
              type="button"
              disabled={sendingOtp}
              onClick={() => void handleResendCode()}
              style={{
                padding: "6px 10px",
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
              {sendingOtp ? "Sending..." : "Send Code"}
            </button>
          </div>

          <form onSubmit={handleVerifyOtp} style={{ display: "grid", gap: 11 }}>
            <div style={rowStyle}>
              <input
                inputMode="numeric"
                maxLength={12}
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 12))
                }
                placeholder="Email OTP (6–12 digits)"
                style={{ ...inputStyle, letterSpacing: "0.2em", fontWeight: 700 }}
              />
              <button
                type="submit"
                disabled={verifyingOtp || otpVerified}
                style={{
                  padding: "7px 12px",
                  borderRadius: 10,
                  border: 0,
                  background: otpVerified ? "#166534" : "#15803D",
                  color: "#FFFFFF",
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {otpVerified ? "✓ Verified" : verifyingOtp ? "..." : "Verify"}
              </button>
            </div>
          </form>

          {otpVerified ? (
            <form onSubmit={handleSavePassword} style={{ display: "grid", gap: 11 }}>
              <div style={rowStyle}>
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New Password (min 8 chars)"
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
                  }}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              <div style={rowStyle}>
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm New Password"
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                style={{
                  width: "100%",
                  padding: "12.5px 18px",
                  borderRadius: 16,
                  border: "1px solid #D9B75A",
                  cursor: "pointer",
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: "#FBE8A6",
                  background: "linear-gradient(180deg, #1B4161 0%, #0C1E2E 100%)",
                }}
              >
                {saving ? "Saving..." : "Save Password"}
              </button>
            </form>
          ) : null}

          <button
            type="button"
            onClick={() => router.push("/account")}
            style={{
              border: 0,
              background: "transparent",
              color: "#0F2537",
              fontSize: 12,
              fontWeight: 700,
              textDecoration: "underline",
              cursor: "pointer",
              marginTop: 4,
            }}
          >
            ← Back to Login
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div style={{ padding: 24, textAlign: "center" }}>Loading...</div>}>
      <ResetPasswordInner />
    </Suspense>
  );
}
