"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function getBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = useMemo(() => getBrowserSupabase(), []);

  const [ready, setReady] = useState(false);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!supabase) {
      setErr("Supabase client কনফিগার করা নেই।");
      setReady(true);
      return;
    }

    let mounted = true;

    async function initRecovery() {
      try {
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const code = params.get("code");
          if (code) {
            const { error } = await supabase!.auth.exchangeCodeForSession(code);
            if (error && mounted) {
              setErr("রিসেট কোডটি মেয়াদোত্তীর্ণ বা অবৈধ। আবার Forgot Password চাপুন।");
            }
          }

          const hash = window.location.hash.replace(/^#/, "");
          if (hash) {
            const hashParams = new URLSearchParams(hash);
            const accessToken = hashParams.get("access_token");
            const refreshToken = hashParams.get("refresh_token");
            if (accessToken && refreshToken) {
              await supabase!.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });
            }
          }
        }

        const { data } = await supabase!.auth.getSession();
        if (mounted) {
          setHasRecoverySession(Boolean(data.session));
          setReady(true);
        }
      } catch {
        if (mounted) {
          setErr("সেশন যাচাই করা যায়নি।");
          setReady(true);
        }
      }
    }

    void initRecovery();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setHasRecoverySession(Boolean(session));
        setReady(true);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");

    if (password.length < 8) {
      setErr("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
      return;
    }
    if (password !== confirmPassword) {
      setErr("Password ও Confirm Password মিলছে না।");
      return;
    }
    if (!supabase) {
      setErr("Supabase client পাওয়া যায়নি।");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErr(error.message || "পাসওয়ার্ড আপডেট করা যায়নি।");
        return;
      }

      setMsg("✅ নতুন পাসওয়ার্ড সেট হয়েছে। Account পেজে নিয়ে যাওয়া হচ্ছে...");
      setTimeout(() => {
        router.push("/account");
      }, 1500);
    } catch {
      setErr("নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "28px 16px",
        background: "#FAF7F2",
        color: "#0F2537",
        fontFamily: "'Hind Siliguri', 'Plus Jakarta Sans', sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 460,
          borderRadius: 26,
          padding: "28px 24px",
          background: "linear-gradient(165deg, #FFFDF8 0%, #FAF5EB 55%, #F0E6D1 100%)",
          border: "1.5px solid #E2D1AC",
          boxShadow: "0 28px 60px -24px rgba(15, 37, 55, 0.35)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div
            style={{
              display: "inline-block",
              padding: "4px 12px",
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              color: "#8D6A1D",
              background: "#FFFFFF",
              border: "1px solid #E3D2AE",
            }}
          >
            IBRO FASHION HOUSE
          </div>
          <h1 style={{ margin: "10px 0 4px", fontSize: 24, fontWeight: 700 }}>
            Reset Password
          </h1>
          <p style={{ margin: 0, fontSize: 12.5, color: "#586D77" }}>
            আপনার অ্যাকাউন্টের জন্য নতুন পাসওয়ার্ড সেট করুন
          </p>
        </div>

        {msg ? (
          <div
            style={{
              marginBottom: 12,
              padding: "10px 12px",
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
              padding: "10px 12px",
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

        {!ready ? (
          <div style={{ textAlign: "center", padding: 20, fontSize: 13 }}>
            রিসেট লিংক যাচাই করা হচ্ছে...
          </div>
        ) : !hasRecoverySession ? (
          <div style={{ display: "grid", gap: 12, textAlign: "center", fontSize: 13 }}>
            <div>
              সক্রিয় রিসেট সেশন পাওয়া যায়নি। ইমেইলের সর্বশেষ লিংক থেকে খুলুন অথবা নতুন রিকোয়েস্ট করুন।
            </div>
            <Link
              href="/account"
              style={{
                padding: "11px 16px",
                borderRadius: 14,
                background: "#0F2537",
                color: "#FBE8A6",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Back to Account / Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleResetSubmit} style={{ display: "grid", gap: 12 }}>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New Password (min 8 chars)"
              style={{
                padding: "11px 14px",
                borderRadius: 14,
                border: "1px solid #DFD2B6",
                background: "#FFFFFF",
                fontSize: 13.5,
              }}
            />
            <input
              required
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm New Password"
              style={{
                padding: "11px 14px",
                borderRadius: 14,
                border: "1px solid #DFD2B6",
                background: "#FFFFFF",
                fontSize: 13.5,
              }}
            />
            <button
              type="submit"
              disabled={loading}
              style={{
                padding: "12.5px 18px",
                borderRadius: 14,
                border: "1px solid #D9B75A",
                background: "linear-gradient(180deg, #1B4161 0%, #0C1E2E 100%)",
                color: "#FBE8A6",
                fontWeight: 700,
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              {loading ? "Updating..." : "Update Password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
