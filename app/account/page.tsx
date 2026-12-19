"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseClient } from "@/lib/supabase";

interface CustomerProfile {
  id: string;
  customer_code?: string;
  full_name: string;
  email: string;
  phone: string;
  address?: string;
  avatar_url?: string;
  password_text?: string;
}

interface OrderItemRow {
  name?: string;
  sku?: string;
  size?: string;
  color?: string;
  quantity?: number;
  price?: number;
}

interface OrderRow {
  id: string;
  order_number: string;
  tracking_code?: string;
  courier_name?: string;
  total: number;
  advance_amount?: number;
  payment_method?: string;
  transaction_id?: string;
  order_status: string;
  payment_status: string;
  delivery_address?: string;
  created_at: string;
  updated_at?: string;
  phone?: string;
  customer_email?: string;
  customer_id?: string;
  items?: OrderItemRow[];
}

const NAVY = "#0F2537";
const GOLD = "#D4AF37";
const CREAM = "#FAF7F2";

const TRACKING_STAGES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
] as const;

function buildCustomerId(profile: CustomerProfile): string {
  if (profile.customer_code && profile.customer_code.trim()) {
    return profile.customer_code.trim();
  }
  const seed = String(profile.id || profile.email || profile.phone || "0");
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  }
  return `IBRO-${String(hash).padStart(5, "0")}`;
}

function getStageIndex(status: string): number {
  const normalized = String(status || "Pending").toLowerCase();
  if (normalized.includes("deliver")) return 4;
  if (normalized.includes("ship") || normalized.includes("transit") || normalized.includes("courier")) {
    return 3;
  }
  if (normalized.includes("process") || normalized.includes("pack")) return 2;
  if (normalized.includes("confirm") || normalized.includes("verif")) return 1;
  return 0;
}

function withCacheBust(url: string, key?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(key ?? Date.now()))}`;
}

export default function AccountPage() {
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [trackingQuery, setTrackingQuery] = useState("");
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [mediaKey, setMediaKey] = useState<number>(Date.now());
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Form states
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    const linkId = "ibro-account-fonts";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Hind+Siliguri:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  const loadOrders = async (profile: CustomerProfile) => {
    setLoadingOrders(true);
    try {
      const res = await fetch(`/api/orders?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data.orders)) return;

      const userEmail = (profile.email || "").toLowerCase();
      const myOrders = (data.orders as OrderRow[]).filter((o) => {
        const orderEmail = String(o.customer_email || "").toLowerCase();
        return (
          (profile.phone && o.phone === profile.phone) ||
          (userEmail && orderEmail === userEmail) ||
          (profile.id && o.customer_id === profile.id)
        );
      });
      setOrders(myOrders);
    } catch {
      // ignore
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ibro_active_customer");
      if (!saved) return;
      const parsed = JSON.parse(saved) as CustomerProfile;
      const withCode = { ...parsed, customer_code: buildCustomerId(parsed) };
      setUser(withCode);
      setFullName(withCode.full_name || "");
      setPhone(withCode.phone || "");
      setAddress(withCode.address || "");
      setAvatarUrl(withCode.avatar_url || "");
      loadOrders(withCode);
    } catch {
      // ignore
    }
  }, []);

  // Live polling for active parcels every 30s
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      loadOrders(user);
    }, 30000);
    return () => clearInterval(timer);
  }, [user]);

  const handleAvatarUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setUploadingAvatar(true);
    setErr("");
    setMsg("");

    const stamp = Date.now();
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      let finalUrl = "";
      if (res.ok && data.url) {
        finalUrl = withCacheBust(data.url, stamp);
      } else {
        finalUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });
      }

      setMediaKey(stamp);
      setAvatarUrl(finalUrl);
      setMsg("✅ প্রোফাইল ছবি/লোগো আপলোড হয়েছে। সেভ করতে Save Changes চাপুন।");
    } catch {
      setErr("ছবি আপলোড করতে সমস্যা হয়েছে।");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const supabase = getSupabaseClient();
    if (!supabase) {
      setErr("ডাটাবেজ সংযোগ পাওয়া যায়নি।");
      return;
    }

    if (mode === "register") {
      if (!fullName.trim() || !email.trim() || !phone.trim() || !password.trim()) {
        setErr("সবগুলো তথ্য পূরণ করুন।");
        return;
      }
      const generatedId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `cust-${Date.now()}`;
      const newProfile: CustomerProfile = {
        id: generatedId,
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        address: address.trim(),
        avatar_url: avatarUrl.trim(),
        password_text: password,
      };
      newProfile.customer_code = buildCustomerId(newProfile);

      const { error } = await supabase
        .from("customer_profiles")
        .upsert(newProfile, { onConflict: "email" });

      if (error) {
        setErr(error.message);
        return;
      }
      localStorage.setItem("ibro_active_customer", JSON.stringify(newProfile));
      setUser(newProfile);
      setMsg("✅ আপনার অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!");
      loadOrders(newProfile);
    } else {
      const idVal = email.trim().toLowerCase();
      const { data, error } = await supabase
        .from("customer_profiles")
        .select("*")
        .or(`email.eq.${idVal},phone.eq.${email.trim()}`)
        .eq("password_text", password)
        .maybeSingle();

      if (error || !data) {
        setErr("ইমেইল/ফোন নম্বর অথবা পাসওয়ার্ড সঠিক নয়।");
        return;
      }
      const profile = data as CustomerProfile;
      profile.customer_code = buildCustomerId(profile);
      localStorage.setItem("ibro_active_customer", JSON.stringify(profile));
      setUser(profile);
      setFullName(profile.full_name || "");
      setPhone(profile.phone || "");
      setAddress(profile.address || "");
      setAvatarUrl(profile.avatar_url || "");
      setMsg("✅ সফলভাবে লগইন হয়েছে!");
      loadOrders(profile);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMsg("");
    setErr("");

    try {
      const customerCode = buildCustomerId(user);
      const updated: CustomerProfile = {
        ...user,
        customer_code: customerCode,
        full_name: fullName.trim() || user.full_name,
        phone: phone.trim() || user.phone,
        address: address.trim(),
        avatar_url: avatarUrl.trim(),
        password_text: newPassword.trim()
          ? newPassword.trim()
          : user.password_text,
      };

      const supabase = getSupabaseClient();
      if (supabase) {
        const patch: Record<string, string> = {
          full_name: updated.full_name,
          phone: updated.phone,
          address: updated.address || "",
          avatar_url: updated.avatar_url || "",
        };
        if (newPassword.trim()) {
          patch.password_text = newPassword.trim();
        }
        const { error } = await supabase
          .from("customer_profiles")
          .update(patch)
          .eq("id", user.id);
        if (error) {
          setErr(error.message);
          return;
        }
      }

      localStorage.setItem("ibro_active_customer", JSON.stringify(updated));
      setUser(updated);
      setNewPassword("");
      setMsg("✅ প্রোফাইল তথ্য সফলভাবে আপডেট হয়েছে!");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("ibro_active_customer");
    setUser(null);
    setOrders([]);
    setTrackingQuery("");
    setNewPassword("");
    setMsg("");
    setErr("");
  };

  const copyCustomerId = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setMsg(`📋 Customer ID (${code}) কপি হয়েছে।`);
    } catch {
      setMsg(`Customer ID: ${code}`);
    }
  };

  const totalParcels = useMemo(
    () =>
      orders.reduce((sum, o) => {
        if (!Array.isArray(o.items) || o.items.length === 0) return sum + 1;
        return (
          sum +
          o.items.reduce((itemSum, it) => itemSum + Number(it.quantity || 1), 0)
        );
      }, 0),
    [orders]
  );

  const activeParcelsCount = useMemo(
    () =>
      orders.filter((o) => {
        const st = String(o.order_status || "").toLowerCase();
        return !st.includes("deliver") && !st.includes("cancel");
      }).length,
    [orders]
  );

  const totalSpent = useMemo(
    () => orders.reduce((acc, o) => acc + Number(o.total || 0), 0),
    [orders]
  );

  const visibleOrders = useMemo(() => {
    const q = trackingQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        String(o.order_number || "").toLowerCase().includes(q) ||
        String(o.tracking_code || "").toLowerCase().includes(q) ||
        String(o.order_status || "").toLowerCase().includes(q) ||
        String(o.transaction_id || "").toLowerCase().includes(q)
    );
  }, [orders, trackingQuery]);

  const customerCode = user ? buildCustomerId(user) : "IBRO-00000";

  const fallbackAvatar =
    "https://ui-avatars.com/api/?name=" +
    encodeURIComponent(fullName || user?.full_name || "Customer") +
    "&background=0F2537&color=D4AF37";

  return (
    <main className="acc-page">
      <style>{`
        .acc-page {
          min-height: 100vh;
          background: ${CREAM};
          color: ${NAVY};
          font-family: 'Hind Siliguri', 'DM Sans', sans-serif;
          padding: 28px 16px 72px;
        }
        .acc-wrap {
          max-width: 1180px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .acc-banner {
          background: ${NAVY};
          color: #fff;
          border-radius: 24px;
          padding: 22px 26px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          border: 1px solid #24415A;
        }
        .acc-back {
          color: ${GOLD};
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
        }
        .acc-title {
          font-family: 'Playfair Display', 'Hind Siliguri', serif;
          font-size: 30px;
          margin: 4px 0 0;
          color: #fff;
        }
        .acc-stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
        }
        .acc-stat-card {
          background: #fff;
          border: 1px solid #E6DFD3;
          border-radius: 18px;
          padding: 15px 18px;
        }
        .acc-stat-label {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #6E828B;
          font-weight: 700;
        }
        .acc-stat-val {
          font-size: 22px;
          font-weight: 700;
          margin-top: 4px;
          color: ${NAVY};
        }
        .acc-grid {
          display: grid;
          grid-template-columns: minmax(0, 420px) minmax(0, 1fr);
          gap: 22px;
          align-items: start;
        }
        .acc-card {
          background: #fff;
          border: 1px solid #E6DFD3;
          border-radius: 24px;
          padding: 24px;
          box-shadow: 0 2px 10px rgba(15, 37, 55, 0.04);
        }
        .acc-card-title {
          font-family: 'Playfair Display', 'Hind Siliguri', serif;
          font-size: 22px;
          margin: 0 0 16px;
          color: ${NAVY};
        }
        .acc-tiktok-profile {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 14px;
          border-radius: 18px;
          background: #FAF7F2;
          border: 1px solid #E6DFD3;
          margin-bottom: 16px;
        }
        .acc-avatar {
          width: 72px;
          height: 72px;
          border-radius: 9999px;
          object-fit: cover;
          border: 2.5px solid ${GOLD};
          flex-shrink: 0;
        }
        .acc-id-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: ${NAVY};
          color: ${GOLD};
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 11px;
          font-weight: 700;
          padding: 3px 10px;
          border-radius: 9999px;
          border: 0;
          cursor: pointer;
          margin-top: 6px;
        }
        .acc-field {
          margin-bottom: 13px;
        }
        .acc-label {
          display: block;
          font-size: 12px;
          font-weight: 700;
          margin-bottom: 5px;
          color: ${NAVY};
        }
        .acc-input, .acc-textarea {
          width: 100%;
          box-sizing: border-box;
          padding: 10px 13px;
          border-radius: 12px;
          border: 1px solid #D8CEBE;
          background: #FAF7F2;
          color: ${NAVY};
          font-size: 13px;
          outline: none;
        }
        .acc-input:focus, .acc-textarea:focus {
          border-color: ${GOLD};
          background: #fff;
        }
        .acc-input:disabled {
          background: #EFECE6;
          color: #5A6F78;
        }
        .acc-btn-primary {
          background: ${NAVY};
          color: #fff;
          border: 1px solid ${GOLD};
          border-radius: 9999px;
          padding: 11px 22px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }
        .acc-btn-primary:hover {
          background: #183852;
        }
        .acc-btn-refresh {
          background: #FAF7F2;
          color: ${NAVY};
          border: 1px solid #D8CEBE;
          border-radius: 9999px;
          padding: 7px 14px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .acc-btn-logout {
          background: #FEF2F2;
          color: #B91C1C;
          border: 1px solid #FECACA;
          border-radius: 9999px;
          padding: 8px 16px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .acc-order-card {
          padding: 16px;
          border-radius: 18px;
          background: #FAF7F2;
          border: 1px solid #E6DFD3;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .acc-stepper {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 6px;
          margin-top: 4px;
        }
        .acc-step {
          padding: 6px 4px;
          border-radius: 10px;
          text-align: center;
          font-size: 10px;
          font-weight: 700;
          border: 1px solid #E2D9CB;
          background: #fff;
          color: #7B8B93;
        }
        .acc-step-done {
          background: ${NAVY};
          color: ${GOLD};
          border-color: ${NAVY};
        }
        .acc-badge {
          background: ${NAVY};
          color: ${GOLD};
          font-size: 11px;
          font-weight: 700;
          padding: 3px 10px;
          border-radius: 9999px;
          display: inline-block;
        }
        .acc-msg-ok {
          background: #ECFDF5;
          border: 1px solid #A7F3D0;
          color: #065F46;
          padding: 12px 16px;
          border-radius: 14px;
          font-size: 13px;
          font-weight: 600;
        }
        .acc-msg-err {
          background: #FEF2F2;
          border: 1px solid #FECACA;
          color: #B91C1C;
          padding: 12px 16px;
          border-radius: 14px;
          font-size: 13px;
          font-weight: 600;
        }
        @media (max-width: 980px) {
          .acc-grid { grid-template-columns: 1fr; }
          .acc-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 560px) {
          .acc-stats { grid-template-columns: 1fr; }
          .acc-stepper { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      <div className="acc-wrap">
        <div className="acc-banner">
          <div>
            <Link href="/" className="acc-back">
              ← Back to Storefront
            </Link>
            <h1 className="acc-title">My Account &amp; Live Parcel Tracking</h1>
          </div>

          {user && (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <img
                src={
                  avatarUrl
                    ? withCacheBust(avatarUrl, mediaKey)
                    : fallbackAvatar
                }
                alt={user.full_name}
                className="acc-avatar"
                style={{ width: 44, height: 44 }}
              />
              <button
                type="button"
                onClick={handleLogout}
                className="acc-btn-logout"
              >
                Logout
              </button>
            </div>
          )}
        </div>

        {msg && <div className="acc-msg-ok">{msg}</div>}
        {err && <div className="acc-msg-err">{err}</div>}

        {!user ? (
          <div className="acc-card" style={{ maxWidth: 460, margin: "0 auto", width: "100%" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 6,
                padding: 4,
                borderRadius: 9999,
                background: "#FAF7F2",
                border: "1px solid #E6DFD3",
                marginBottom: 18,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErr("");
                }}
                style={{
                  padding: "9px 12px",
                  borderRadius: 9999,
                  border: 0,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  background: mode === "login" ? NAVY : "transparent",
                  color: mode === "login" ? "#fff" : NAVY,
                }}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErr("");
                }}
                style={{
                  padding: "9px 12px",
                  borderRadius: 9999,
                  border: 0,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  background: mode === "register" ? NAVY : "transparent",
                  color: mode === "register" ? "#fff" : NAVY,
                }}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuth}>
              {mode === "register" && (
                <div className="acc-field">
                  <label className="acc-label">Full Name</label>
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="acc-input"
                  />
                </div>
              )}

              <div className="acc-field">
                <label className="acc-label">
                  {mode === "login" ? "Email or Phone" : "Email Address"}
                </label>
                <input
                  required
                  type={mode === "login" ? "text" : "email"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@mail.com"
                  className="acc-input"
                />
              </div>

              {mode === "register" && (
                <div className="acc-field">
                  <label className="acc-label">Phone Number</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="acc-input"
                  />
                </div>
              )}

              <div className="acc-field">
                <label className="acc-label">Password</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="acc-input"
                />
              </div>

              <button
                type="submit"
                className="acc-btn-primary"
                style={{ width: "100%" }}
              >
                {mode === "login" ? "Login to Account" : "Create Account"}
              </button>
            </form>
          </div>
        ) : (
          <>
            <div className="acc-stats">
              <div className="acc-stat-card">
                <div className="acc-stat-label">Total Orders</div>
                <div className="acc-stat-val">{orders.length}</div>
              </div>
              <div className="acc-stat-card">
                <div className="acc-stat-label">Total Parcels</div>
                <div className="acc-stat-val">{totalParcels}</div>
              </div>
              <div className="acc-stat-card">
                <div className="acc-stat-label">Live In Transit</div>
                <div className="acc-stat-val" style={{ color: "#15803D" }}>
                  ● {activeParcelsCount}
                </div>
              </div>
              <div className="acc-stat-card">
                <div className="acc-stat-label">Total Order Value</div>
                <div className="acc-stat-val" style={{ color: GOLD }}>
                  ৳{totalSpent.toLocaleString("en-BD")}
                </div>
              </div>
            </div>

            <div className="acc-grid">
              {/* TikTok-style Profile & Edit */}
              <form onSubmit={handleUpdateProfile} className="acc-card">
                <h2 className="acc-card-title">Profile Information</h2>

                <div className="acc-tiktok-profile">
                  <img
                    src={
                      avatarUrl
                        ? withCacheBust(avatarUrl, mediaKey)
                        : fallbackAvatar
                    }
                    alt={fullName || user.full_name}
                    className="acc-avatar"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 16, lineHeight: 1.2 }}>
                      {fullName || user.full_name}
                    </div>
                    <div style={{ fontSize: 12, color: "#4B5F69", marginTop: 3 }}>
                      ✉️ {user.email}
                    </div>
                    <div style={{ fontSize: 12, color: "#4B5F69", fontWeight: 600 }}>
                      📞 {phone || user.phone || "—"}
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                      <button
                        type="button"
                        onClick={() => copyCustomerId(customerCode)}
                        className="acc-id-chip"
                        title="Click to copy Customer ID"
                      >
                        ID: {customerCode} 📋
                      </button>
                      <label
                        style={{
                          marginTop: 6,
                          fontSize: 11,
                          fontWeight: 700,
                          color: NAVY,
                          background: "#fff",
                          border: "1px solid #D8CEBE",
                          padding: "3px 10px",
                          borderRadius: 9999,
                          cursor: "pointer",
                        }}
                      >
                        {uploadingAvatar ? "Uploading..." : "📷 Change Photo / Logo"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleAvatarUpload(e.target.files)}
                          style={{ display: "none" }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="acc-field">
                  <label className="acc-label">Customer ID (Admin Reference)</label>
                  <input disabled value={customerCode} className="acc-input" />
                </div>

                <div className="acc-field">
                  <label className="acc-label">Name</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="acc-input"
                  />
                </div>

                <div className="acc-field">
                  <label className="acc-label">Email</label>
                  <input disabled value={user.email} className="acc-input" />
                </div>

                <div className="acc-field">
                  <label className="acc-label">Phone</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="acc-input"
                  />
                </div>

                <div className="acc-field">
                  <label className="acc-label">Delivery Address</label>
                  <textarea
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="acc-textarea"
                  />
                </div>

                <div className="acc-field">
                  <label className="acc-label">New Password (ঐচ্ছিক)</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="পাসওয়ার্ড বদলাতে চাইলে লিখুন"
                    className="acc-input"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || uploadingAvatar}
                  className="acc-btn-primary"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </form>

              {/* My Orders & Live Parcel Tracking */}
              <div className="acc-card">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    marginBottom: 14,
                  }}
                >
                  <h2 className="acc-card-title" style={{ margin: 0 }}>
                    My Orders &amp; Live Tracking ({visibleOrders.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => loadOrders(user)}
                    className="acc-btn-refresh"
                  >
                    🔄 Refresh Live Status
                  </button>
                </div>

                <div className="acc-field">
                  <input
                    type="text"
                    value={trackingQuery}
                    onChange={(e) => setTrackingQuery(e.target.value)}
                    placeholder="Order Number, Tracking Code বা TrxID দিয়ে পার্সেল খুঁজুন..."
                    className="acc-input"
                  />
                </div>

                {loadingOrders ? (
                  <p style={{ fontSize: 13, color: "#6E828B" }}>
                    Loading orders &amp; live parcel tracking...
                  </p>
                ) : visibleOrders.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "44px 16px",
                      borderRadius: 18,
                      background: "#FAF7F2",
                      border: "1px dashed #D8CEBE",
                      color: "#6E828B",
                      fontSize: 14,
                    }}
                  >
                    আপনার কোনো অর্ডার পাওয়া যায়নি।
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {visibleOrders.map((ord) => {
                      const stageIdx = getStageIndex(ord.order_status);
                      const isCancelled = String(ord.order_status || "")
                        .toLowerCase()
                        .includes("cancel");

                      return (
                        <div
                          key={ord.id || ord.order_number}
                          className="acc-order-card"
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              justifyContent: "space-between",
                              gap: 8,
                            }}
                          >
                            <div>
                              <strong style={{ fontSize: 15 }}>
                                {ord.order_number}
                              </strong>
                              {ord.tracking_code && (
                                <span
                                  style={{
                                    marginLeft: 8,
                                    fontSize: 11,
                                    fontWeight: 700,
                                    color: "#3A4F59",
                                  }}
                                >
                                  · Tracking: {ord.tracking_code}
                                  {ord.courier_name ? ` (${ord.courier_name})` : ""}
                                </span>
                              )}
                              <div style={{ fontSize: 11, color: "#6E828B" }}>
                                {ord.created_at
                                  ? new Date(ord.created_at).toLocaleString("en-GB")
                                  : "—"}
                              </div>
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <strong style={{ fontSize: 15 }}>
                                ৳{Number(ord.total || 0).toLocaleString("en-BD")}
                              </strong>
                              <div>
                                <span
                                  className="acc-badge"
                                  style={
                                    isCancelled
                                      ? { background: "#DC2626", color: "#fff" }
                                      : undefined
                                  }
                                >
                                  {ord.order_status || "Pending"}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Live Parcel Tracking Stepper */}
                          {!isCancelled && (
                            <div className="acc-stepper">
                              {TRACKING_STAGES.map((stage, idx) => (
                                <div
                                  key={stage}
                                  className={`acc-step ${
                                    idx <= stageIdx ? "acc-step-done" : ""
                                  }`}
                                >
                                  {idx <= stageIdx ? "✓ " : ""}
                                  {stage}
                                </div>
                              ))}
                            </div>
                          )}

                          {(ord.payment_method || ord.transaction_id) && (
                            <div style={{ fontSize: 11, color: "#3A4F59" }}>
                              {ord.payment_method || "Payment"} · Advance: ৳
                              {Number(ord.advance_amount || 0)} · TrxID:{" "}
                              <strong>{ord.transaction_id || "—"}</strong> ·
                              Payment: <strong>{ord.payment_status || "pending"}</strong>
                            </div>
                          )}

                          {ord.delivery_address && (
                            <div style={{ fontSize: 11, color: "#4B5F69" }}>
                              📍 {ord.delivery_address}
                            </div>
                          )}

                          {Array.isArray(ord.items) && ord.items.length > 0 && (
                            <ul
                              style={{
                                margin: 0,
                                paddingLeft: 18,
                                fontSize: 12,
                                color: "#3A4F59",
                              }}
                            >
                              {ord.items.map((it, i) => (
                                <li key={i}>
                                  {it.name} {it.sku ? `[${it.sku}]` : ""} —{" "}
                                  {it.size || "M"}, {it.color || "Default"} ×{" "}
                                  {it.quantity || 1}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
