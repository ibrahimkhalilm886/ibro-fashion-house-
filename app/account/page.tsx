"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseClient } from "@/lib/supabase";
import { buildWhatsAppLink } from "@/lib/auth-guards";

interface CustomerProfile {
  id: string;
  customer_code?: string;
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number?: string;
  address?: string;
  avatar_url?: string;
  email_verified?: boolean;
  whatsapp_verified?: boolean;
  account_status?: "pending" | "active" | "suspended";
  created_at?: string;
}

interface OrderItemRow {
  productId?: string;
  name?: string;
  sku?: string;
  size?: string;
  color?: string;
  quantity?: number;
  price?: number;
  image_url?: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  tracking_code?: string;
  courier_name?: string;
  hub_status?: string;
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

interface LoyaltyRule {
  pointsPer100Tk: number;
  nextRewardThreshold: number;
  couponLabel: string;
  vipEnabled: boolean;
}

type SidebarTab =
  | "account"
  | "orders"
  | "track"
  | "wallet"
  | "points"
  | "wishlist"
  | "addresses"
  | "returns"
  | "support";

const NAVY = "#0F2537";
const GOLD = "#D4AF37";
const CREAM = "#FAF7F2";

const TRACKING_STAGES = [
  "Order Placed",
  "Processing",
  "In Courier",
  "Out for Delivery",
  "Delivered",
] as const;

const SIDEBAR_ITEMS: { key: SidebarTab; label: string; icon: string }[] = [
  { key: "account", label: "My Account", icon: "👤" },
  { key: "orders", label: "My Orders", icon: "📦" },
  { key: "track", label: "Track Parcel", icon: "🚚" },
  { key: "wallet", label: "My Wallet", icon: "💳" },
  { key: "points", label: "My Points", icon: "⭐" },
  { key: "wishlist", label: "Wishlist", icon: "🤍" },
  { key: "addresses", label: "Address Book", icon: "📍" },
  { key: "returns", label: "Returns & Refunds", icon: "↩️" },
  { key: "support", label: "Support", icon: "🎧" },
];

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

function classifyOrderStatus(status: string):
  | "delivered"
  | "cancelled"
  | "returned"
  | "courier"
  | "processing"
  | "placed" {
  const s = String(status || "").toLowerCase();
  if (s.includes("return")) return "returned";
  if (s.includes("cancel")) return "cancelled";
  if (s.includes("deliver")) return "delivered";
  if (s.includes("out for delivery")) return "courier";
  if (
    s.includes("courier") ||
    s.includes("ship") ||
    s.includes("transit") ||
    s.includes("hub")
  ) {
    return "courier";
  }
  if (s.includes("process") || s.includes("confirm") || s.includes("pack")) {
    return "processing";
  }
  return "placed";
}

function getStageIndex(status: string): number {
  const kind = classifyOrderStatus(status);
  if (kind === "delivered") return 4;
  if (String(status || "").toLowerCase().includes("out for delivery")) return 3;
  if (kind === "courier") return 2;
  if (kind === "processing") return 1;
  return 0;
}

function withCacheBust(url: string, key?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(key ?? Date.now()))}`;
}

export default function AccountPage() {
  const [activeTab, setActiveTab] = useState<SidebarTab>("account");
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [rememberSession, setRememberSession] = useState(true);

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [loyaltyRule, setLoyaltyRule] = useState<LoyaltyRule>({
    pointsPer100Tk: 1,
    nextRewardThreshold: 500,
    couponLabel: "Premium Discount Coupon",
    vipEnabled: true,
  });

  const [trackingQuery, setTrackingQuery] = useState("");
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<OrderRow | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [refreshingHub, setRefreshingHub] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [mediaKey, setMediaKey] = useState<number>(Date.now());
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Auth & Profile form states
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [address, setAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Return request form state
  const [returnOrderId, setReturnOrderId] = useState("");
  const [returnReason, setReturnReason] = useState("");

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

  useEffect(() => {
    if (otpSecondsLeft <= 0) return;
    const t = setInterval(() => setOtpSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [otpSecondsLeft]);

  useEffect(() => {
    fetch(`/api/settings?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const s = d?.settings;
        if (!s) return;
        setLoyaltyRule({
          pointsPer100Tk: Number(s.loyaltyPointsPer100Tk ?? s.pointsPer100Tk ?? 1) || 1,
          nextRewardThreshold:
            Number(s.loyaltyRewardThreshold ?? s.nextRewardThreshold ?? 500) || 500,
          couponLabel: String(s.loyaltyCouponLabel || "Premium Discount Coupon"),
          vipEnabled: s.loyaltyVipEnabled !== false,
        });
      })
      .catch(() => null);
  }, []);

  const loadOrders = async (authUserId: string) => {
    setLoadingOrders(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("customer_id", authUserId)
        .order("created_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        setOrders(data as OrderRow[]);
      }
    } catch {
      // ignore
    } finally {
      setLoadingOrders(false);
    }
  };

  const hydrateFromSupabaseSession = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data } = await supabase.auth.getUser();
    const authUser = data.user;
    if (!authUser) return;

    const { data: prof } = await supabase
      .from("customer_profiles")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle();

    const merged: CustomerProfile = {
      id: authUser.id,
      full_name: prof?.full_name || authUser.user_metadata?.full_name || "Customer",
      email: prof?.email || authUser.email || "",
      phone: prof?.phone || authUser.user_metadata?.phone || "",
      whatsapp_number:
        prof?.whatsapp_number || authUser.user_metadata?.whatsapp_number || "",
      address: prof?.address || "",
      avatar_url: prof?.avatar_url || "",
      email_verified: Boolean(prof?.email_verified),
      whatsapp_verified: Boolean(prof?.whatsapp_verified),
      account_status: prof?.account_status || "pending",
      created_at: prof?.created_at || authUser.created_at,
    };
    merged.customer_code = buildCustomerId(merged);

    setUser(merged);
    setFullName(merged.full_name);
    setEmail(merged.email);
    setPhone(merged.phone);
    setWhatsappNumber(merged.whatsapp_number || "");
    setAddress(merged.address || "");
    setAvatarUrl(merged.avatar_url || "");
    loadOrders(authUser.id);
  };

  useEffect(() => {
    try {
      const wl = localStorage.getItem("ibro_wishlist");
      if (wl) setWishlistIds(JSON.parse(wl));
    } catch {
      // ignore
    }
    void hydrateFromSupabaseSession();
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    const timer = setInterval(() => {
      void loadOrders(user.id);
    }, 20000);
    return () => clearInterval(timer);
  }, [user?.id]);

  const handleRefreshFromHub = async () => {
    if (!user?.id) return;
    setRefreshingHub(true);
    setErr("");
    try {
      await loadOrders(user.id);
      setMsg("🔄 IBRO Business Hub থেকে সর্বশেষ ডেলিভারি ও স্ট্যাটাস আপডেট হয়েছে।");
    } finally {
      setRefreshingHub(false);
    }
  };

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

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();

      const finalUrl =
        res.ok && data.url
          ? withCacheBust(data.url, stamp)
          : await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ""));
              reader.readAsDataURL(file);
            });

      setMediaKey(stamp);
      setAvatarUrl(finalUrl);
      setMsg("✅ প্রোফাইল ছবি আপলোড হয়েছে। সেভ করতে Save Changes চাপুন।");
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
          email: email.trim().toLowerCase(),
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
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "লগইন ব্যর্থ হয়েছে।");
      return;
    }

    const supabase = getSupabaseClient();
    if (supabase && data.session?.access_token && data.session?.refresh_token) {
      await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (!rememberSession && typeof window !== "undefined") {
        window.sessionStorage.setItem("ibro_ephemeral_session", "1");
      }
    }
    await hydrateFromSupabaseSession();
    setMsg("✅ লগইন সম্পন্ন হয়েছে।");
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), token: otpCode.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "OTP যাচাই করা যায়নি।");
      return;
    }

    const supabase = getSupabaseClient();
    if (supabase && data.session?.access_token && data.session?.refresh_token) {
      await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
    }
    setOtpStep(false);
    setOtpCode("");
    await hydrateFromSupabaseSession();
    setMsg("✅ ইমেইল ভেরিফাই হয়েছে। অ্যাকাউন্ট Active!");
  };

  const handleForgotPassword = async () => {
    setErr("");
    if (!email.trim()) {
      setErr("আগে Email Address লিখুন।");
      return;
    }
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
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMsg("");
    setErr("");

    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;

      const { data, error } = await supabase
        .from("customer_profiles")
        .update({
          full_name: fullName.trim() || user.full_name,
          phone: phone.trim() || user.phone,
          whatsapp_number: (whatsappNumber || phone).trim(),
          address: address.trim(),
          avatar_url: avatarUrl.trim(),
        })
        .eq("id", user.id)
        .select()
        .single();

      if (error) {
        setErr(error.message);
        return;
      }
      setUser({ ...(data as CustomerProfile), customer_code: buildCustomerId(data) });
      setMsg("✅ প্রোফাইল তথ্য আপডেট হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnOrderId || !returnReason.trim()) {
      setErr("অর্ডার নির্বাচন করুন এবং রিটার্নের কারণ লিখুন।");
      return;
    }
    setErr("");
    setMsg(`✅ Order ${returnOrderId}-এর Return/Refund রিকোয়েস্ট গ্রহণ করা হয়েছে।`);
    setReturnReason("");
  };

  const handleLogout = async () => {
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("ibro_ephemeral_session");
    }
    setUser(null);
    setOrders([]);
    setSelectedOrderDetail(null);
    setMsg("");
    setErr("");
  };

  const stats = useMemo(() => {
    let delivered = 0;
    let cancelled = 0;
    let returned = 0;
    let totalSpent = 0;

    for (const o of orders) {
      const effectiveStatus = o.hub_status || o.order_status;
      const kind = classifyOrderStatus(effectiveStatus);
      if (kind === "delivered") delivered += 1;
      else if (kind === "cancelled") cancelled += 1;
      else if (kind === "returned") returned += 1;

      if (kind !== "cancelled") totalSpent += Number(o.total || 0);
    }

    const loyaltyPoints = Math.floor(totalSpent / 100) * loyaltyRule.pointsPer100Tk;
    const nextRewardThreshold = Math.max(100, loyaltyRule.nextRewardThreshold);
    const pointsToNext = Math.max(
      0,
      nextRewardThreshold - (loyaltyPoints % nextRewardThreshold || nextRewardThreshold)
    );
    const progressPct = Math.min(
      100,
      Math.round(((loyaltyPoints % nextRewardThreshold) / nextRewardThreshold) * 100)
    );

    const lastOrderDate = orders[0]?.created_at
      ? new Date(orders[0].created_at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "—";

    return {
      totalOrders: orders.length,
      delivered,
      cancelled,
      returned,
      totalSpent,
      loyaltyPoints,
      nextRewardThreshold,
      pointsToNext,
      progressPct,
      lastOrderDate,
    };
  }, [orders, loyaltyRule]);

  const trackedOrder = useMemo(() => {
    const q = trackingQuery.trim().toLowerCase();
    if (!q) return selectedOrderDetail || orders[0] || null;
    return (
      orders.find(
        (o) =>
          String(o.order_number || "").toLowerCase().includes(q) ||
          String(o.tracking_code || "").toLowerCase().includes(q)
      ) || null
    );
  }, [orders, trackingQuery, selectedOrderDetail]);

  const memberSince = useMemo(() => {
    const raw = user?.created_at;
    if (!raw) return "Nov 30, 2026";
    const d = new Date(raw);
    return Number.isNaN(d.getTime())
      ? "Nov 30, 2026"
      : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }, [user?.created_at]);

  const customerCode = user ? buildCustomerId(user) : "IBRO-00000";
  const fallbackAvatar =
    "https://ui-avatars.com/api/?name=" +
    encodeURIComponent(fullName || user?.full_name || "Customer") +
    "&background=0F2537&color=D4AF37";

  const waHref = buildWhatsAppLink(
    user?.whatsapp_number || user?.phone || "8801700000000",
    `Hello IBRO Fashion House, ID: ${customerCode}`
  );

  const renderOrderCard = (ord: OrderRow) => {
    const effectiveStatus = ord.hub_status || ord.order_status || "Order Placed";
    const kind = classifyOrderStatus(effectiveStatus);
    const stageIdx = getStageIndex(effectiveStatus);
    const firstImg = ord.items?.[0]?.image_url;

    const badgeStyle: React.CSSProperties =
      kind === "delivered"
        ? { background: "#DCFCE7", color: "#15803D" }
        : kind === "cancelled"
          ? { background: "#FEE2E2", color: "#B91C1C" }
          : kind === "returned"
            ? { background: "#FFEDD5", color: "#C2410C" }
            : kind === "courier"
              ? { background: "#DBEAFE", color: "#1D4ED8" }
              : { background: "#FEF3C7", color: "#92400E" };

    return (
      <div key={ord.id || ord.order_number} className="p-order-row">
        <div className="p-order-thumb">
          {firstImg ? (
            <img src={withCacheBust(firstImg, mediaKey)} alt={ord.order_number} />
          ) : (
            <span>🧥</span>
          )}
        </div>
        <div className="p-order-meta">
          <div style={{ fontWeight: 700, fontSize: 14, color: NAVY }}>
            Order #{ord.order_number}
          </div>
          <div style={{ fontSize: 11, color: "#6E828B" }}>
            Hub Stage: <strong>{TRACKING_STAGES[stageIdx]}</strong>
          </div>
        </div>
        <span className="p-status-pill" style={badgeStyle}>
          {effectiveStatus}
        </span>
        <div style={{ fontWeight: 700, fontSize: 14, color: NAVY }}>
          ৳{Number(ord.total || 0).toLocaleString("en-BD")}
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedOrderDetail(ord);
            setActiveTab("track");
          }}
          className="p-btn-dark"
        >
          Track Parcel →
        </button>
      </div>
    );
  };

  return (
    <main className="p-shell">
      <style>{`
        .p-shell { min-height: 100vh; background: ${CREAM}; color: ${NAVY}; font-family: 'Hind Siliguri', 'DM Sans', sans-serif; }
        .p-layout { display: grid; grid-template-columns: 245px minmax(0, 1fr); min-height: 100vh; }
        .p-sidebar { background: ${NAVY}; color: #fff; padding: 20px 14px; display: flex; flex-direction: column; justify-content: space-between; }
        .p-nav-btn { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 12px; border: 0; background: transparent; color: rgba(255,255,255,0.85); font-size: 13px; font-weight: 600; text-align: left; cursor: pointer; margin-bottom: 4px; }
        .p-nav-active { background: #F2DF9B; color: ${NAVY}; font-weight: 700; }
        .p-main { padding: 22px 24px 64px; max-width: 1320px; width: 100%; margin: 0 auto; box-sizing: border-box; }
        .p-top-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) repeat(4, minmax(0, 0.72fr)); gap: 14px; }
        .p-mid-grid, .p-bot-grid { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 16px; margin-top: 16px; }
        .p-card { background: #fff; border: 1px solid #E6DFD3; border-radius: 20px; padding: 18px; }
        .p-stat-card { background: #fff; border: 1px solid #E6DFD3; border-radius: 20px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; }
        .p-loyalty-banner { background: linear-gradient(135deg, ${NAVY} 0%, #1B3B54 100%); color: #fff; border-radius: 20px; padding: 20px; }
        .p-track-banner { background: linear-gradient(135deg, ${NAVY} 0%, #1A3950 100%); color: #fff; border-radius: 16px; padding: 16px 18px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
        .p-stepper { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
        .p-step-box { text-align: center; padding: 8px 6px; border-radius: 12px; border: 1px solid #E6DFD3; background: #FAF7F2; font-size: 11px; font-weight: 700; }
        .p-step-done { background: #ECFDF5; border-color: #86EFAC; color: #166534; }
        .p-step-current { background: #FEF9E7; border-color: ${GOLD}; color: ${NAVY}; }
        .p-order-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; background: #FAF7F2; border: 1px solid #E6DFD3; }
        .p-order-thumb { width: 48px; height: 56px; border-radius: 10px; background: #fff; overflow: hidden; display: flex; align-items: center; justify-content: center; }
        .p-order-thumb img { width: 100%; height: 100%; object-fit: cover; }
        .p-order-meta { flex: 1; min-width: 160px; }
        .p-status-pill { padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 700; }
        .p-btn-dark { background: ${NAVY}; color: #fff; border: 0; border-radius: 9999px; padding: 7px 13px; font-size: 11px; font-weight: 700; cursor: pointer; }
        .p-btn-outline { background: #fff; color: ${NAVY}; border: 1px solid #D8CEBE; border-radius: 9999px; padding: 7px 12px; font-size: 11px; font-weight: 700; cursor: pointer; }
        .p-input, .p-textarea, .p-select { width: 100%; box-sizing: border-box; padding: 9px 12px; border-radius: 12px; border: 1px solid #D8CEBE; background: #FAF7F2; color: ${NAVY}; font-size: 13px; }
        @media (max-width: 1120px) { .p-top-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .p-mid-grid, .p-bot-grid { grid-template-columns: 1fr; } }
        @media (max-width: 820px) { .p-layout { grid-template-columns: 1fr; } .p-sidebar { flex-direction: row; overflow-x: auto; } }
      `}</style>

      <div className="p-layout">
        <aside className="p-sidebar">
          <div>
            <div style={{ padding: "4px 8px 16px", borderBottom: "1px solid rgba(255,255,255,0.12)", marginBottom: 12 }}>
              <Link href="/" style={{ color: GOLD, fontSize: 11, fontWeight: 700, textDecoration: "none" }}>
                ← Storefront
              </Link>
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 700, marginTop: 4 }}>
                IBRO
              </div>
            </div>
            {SIDEBAR_ITEMS.map((item) => (
              <button
                type="button"
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`p-nav-btn ${activeTab === item.key ? "p-nav-active" : ""}`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
            {user && (
              <button type="button" onClick={handleLogout} className="p-nav-btn" style={{ color: "#FCA5A5" }}>
                <span>↪</span>
                <span>Logout</span>
              </button>
            )}
          </div>
          <div style={{ textAlign: "center", fontSize: 11, opacity: 0.75 }}>IBRO Fashion House</div>
        </aside>

        <div className="p-main">
          {msg && (
            <div style={{ background: "#ECFDF5", border: "1px solid #A7F3D0", color: "#065F46", padding: "10px 16px", borderRadius: 14, fontSize: 13, fontWeight: 600, marginBottom: 14 }}>
              {msg}
            </div>
          )}
          {err && (
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C", padding: "10px 16px", borderRadius: 14, fontSize: 13, fontWeight: 600, marginBottom: 14 }}>
              {err}
            </div>
          )}

          {!user ? (
            <div className="p-card" style={{ maxWidth: 460, margin: "40px auto" }}>
              {otpStep ? (
                <form onSubmit={handleVerifyOtpSubmit} style={{ display: "grid", gap: 10 }}>
                  <h3 style={{ margin: 0 }}>Email OTP Verification</h3>
                  <div style={{ fontSize: 12, color: "#4B5F69" }}>
                    {email} — মেয়াদ: {Math.floor(otpSecondsLeft / 60)}:{String(otpSecondsLeft % 60).padStart(2, "0")}
                  </div>
                  <input required value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="6-digit OTP" className="p-input" />
                  <button type="submit" className="p-btn-dark" style={{ padding: 12 }}>
                    Verify OTP
                  </button>
                </form>
              ) : (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: CREAM, padding: 4, borderRadius: 9999, marginBottom: 16 }}>
                    <button
                      type="button"
                      onClick={() => setMode("login")}
                      className="p-btn-dark"
                      style={{ background: mode === "login" ? NAVY : "transparent", color: mode === "login" ? "#fff" : NAVY }}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("register")}
                      className="p-btn-dark"
                      style={{ background: mode === "register" ? NAVY : "transparent", color: mode === "register" ? "#fff" : NAVY }}
                    >
                      Create Account
                    </button>
                  </div>
                  <form onSubmit={handleAuth} style={{ display: "grid", gap: 10 }}>
                    {mode === "register" && (
                      <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="p-input" />
                    )}
                    <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" className="p-input" />
                    {mode === "register" && (
                      <>
                        <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile Number (01XXXXXXXXX)" className="p-input" />
                        <input required value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="WhatsApp Number" className="p-input" />
                      </>
                    )}
                    <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8 chars)" className="p-input" />
                    {mode === "register" && (
                      <input required type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm Password" className="p-input" />
                    )}
                    {mode === "login" && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <input type="checkbox" checked={rememberSession} onChange={(e) => setRememberSession(e.target.checked)} />
                          Remember Session
                        </label>
                        <button type="button" onClick={handleForgotPassword} style={{ background: "none", border: 0, color: NAVY, fontWeight: 700, cursor: "pointer" }}>
                          Forgot Password?
                        </button>
                      </div>
                    )}
                    <button type="submit" className="p-btn-dark" style={{ padding: 12 }}>
                      {mode === "login" ? "Login to Account" : "Send Email OTP"}
                    </button>
                  </form>
                </>
              )}
            </div>
          ) : activeTab === "account" ? (
            <>
              <section className="p-top-grid">
                <div className="p-card" style={{ background: "#FFF9EC", borderColor: "#EADBB8" }}>
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <img
                      src={avatarUrl ? withCacheBust(avatarUrl, mediaKey) : fallbackAvatar}
                      alt={user.full_name}
                      style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: `2.5px solid ${GOLD}` }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 18, fontWeight: 700 }}>{fullName || user.full_name}</div>
                      <div style={{ fontSize: 12, color: "#4B5F69" }}>{user.email}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6, fontSize: 10, fontWeight: 700 }}>
                        <span style={{ background: NAVY, color: GOLD, borderRadius: 9999, padding: "2px 8px" }}>
                          ID: {customerCode}
                        </span>
                        <span style={{ background: "#DCFCE7", color: "#15803D", borderRadius: 9999, padding: "2px 8px" }}>
                          Email: {user.email_verified ? "Verified" : "Unverified"}
                        </span>
                        <span style={{ background: user.whatsapp_verified ? "#DCFCE7" : "#FEF3C7", color: user.whatsapp_verified ? "#15803D" : "#92400E", borderRadius: 9999, padding: "2px 8px" }}>
                          WA: {user.whatsapp_verified ? "Verified" : "Unverified"}
                        </span>
                      </div>
                      <a href={waHref} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 6, fontSize: 11, fontWeight: 700, color: "#15803D" }}>
                        WhatsApp Chat →
                      </a>
                    </div>
                  </div>
                </div>

                <div className="p-stat-card">
                  <div>🛒</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.totalOrders}</div>
                  <div style={{ fontSize: 12 }}>Total Orders</div>
                </div>
                <div className="p-stat-card">
                  <div>🚚</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.delivered}</div>
                  <div style={{ fontSize: 12 }}>Delivered</div>
                </div>
                <div className="p-stat-card">
                  <div>✕</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.cancelled}</div>
                  <div style={{ fontSize: 12 }}>Cancelled</div>
                </div>
                <div className="p-stat-card">
                  <div>↩</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.returned}</div>
                  <div style={{ fontSize: 12 }}>Returned</div>
                </div>
              </section>

              <section className="p-mid-grid">
                <div className="p-loyalty-banner">
                  <div style={{ fontSize: 12, color: GOLD, fontWeight: 700 }}>IBRO Loyalty Rewards</div>
                  <div style={{ fontSize: 30, fontWeight: 700, marginTop: 6 }}>
                    {stats.loyaltyPoints} <span style={{ fontSize: 15 }}>/ {stats.nextRewardThreshold}</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 9999, background: "rgba(255,255,255,0.16)", marginTop: 12, overflow: "hidden" }}>
                    <div style={{ width: `${stats.progressPct}%`, height: "100%", background: GOLD }} />
                  </div>
                  <div style={{ fontSize: 12, marginTop: 10 }}>
                    পরবর্তী রিওয়ার্ডের জন্য আরও <strong>{stats.pointsToNext}</strong> পয়েন্ট প্রয়োজন।
                  </div>
                </div>

                <div className="p-card">
                  <div className="p-track-banner">
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>📍 Track Your Parcel</div>
                      <div style={{ fontSize: 11, opacity: 0.8 }}>Member since {memberSince}</div>
                    </div>
                    <button type="button" onClick={handleRefreshFromHub} disabled={refreshingHub} className="p-btn-outline">
                      {refreshingHub ? "Refreshing..." : "🔄 Refresh Hub"}
                    </button>
                  </div>
                  <input
                    value={trackingQuery}
                    onChange={(e) => setTrackingQuery(e.target.value)}
                    placeholder="Enter Order ID or Tracking Number..."
                    className="p-input"
                    style={{ marginTop: 12 }}
                  />
                  <div className="p-stepper">
                    {TRACKING_STAGES.map((stage, idx) => {
                      const activeStatus = trackedOrder?.hub_status || trackedOrder?.order_status || "Order Placed";
                      const activeIdx = trackedOrder ? getStageIndex(activeStatus) : 0;
                      return (
                        <div
                          key={stage}
                          className={`p-step-box ${idx < activeIdx ? "p-step-done" : idx === activeIdx ? "p-step-current" : ""}`}
                        >
                          {idx <= activeIdx ? "✓ " : ""}
                          {stage}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="p-bot-grid">
                <form onSubmit={handleUpdateProfile} className="p-card" style={{ display: "grid", gap: 10 }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>ⓘ Quick Info &amp; Edit</div>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Name" className="p-input" />
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="p-input" />
                  <input value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="WhatsApp Number" className="p-input" />
                  <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery Address" className="p-textarea" />
                  <label className="p-btn-outline" style={{ textAlign: "center" }}>
                    Upload Avatar
                    <input type="file" accept="image/*" onChange={(e) => handleAvatarUpload(e.target.files)} style={{ display: "none" }} />
                  </label>
                  <button type="submit" disabled={saving || uploadingAvatar} className="p-btn-dark" style={{ padding: 10 }}>
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </form>

                <div className="p-card">
                  <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 12 }}>🛍 Recent Orders</div>
                  {loadingOrders ? (
                    <p style={{ fontSize: 13 }}>Loading orders...</p>
                  ) : orders.length === 0 ? (
                    <div style={{ textAlign: "center", padding: 32, background: CREAM, borderRadius: 16, fontSize: 13 }}>
                      আপনার কোনো অর্ডার পাওয়া যায়নি।
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 10 }}>{orders.slice(0, 5).map(renderOrderCard)}</div>
                  )}
                </div>
              </section>
            </>
          ) : activeTab === "orders" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>My Orders ({orders.length})</h2>
              <div style={{ display: "grid", gap: 10 }}>{orders.map(renderOrderCard)}</div>
            </div>
          ) : activeTab === "track" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>Live Parcel Tracking</h2>
              <div className="p-stepper">
                {TRACKING_STAGES.map((stage, idx) => {
                  const activeStatus = trackedOrder?.hub_status || trackedOrder?.order_status || "Order Placed";
                  const activeIdx = trackedOrder ? getStageIndex(activeStatus) : 0;
                  return (
                    <div key={stage} className={`p-step-box ${idx < activeIdx ? "p-step-done" : idx === activeIdx ? "p-step-current" : ""}`}>
                      {idx <= activeIdx ? "✓ " : ""}
                      {stage}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeTab === "points" ? (
            <div className="p-loyalty-banner">
              <div style={{ fontSize: 32, fontWeight: 700 }}>{stats.loyaltyPoints} Points</div>
              <div style={{ fontSize: 12, marginTop: 6 }}>• প্রতি ১০০ টাকায় {loyaltyRule.pointsPer100Tk} পয়েন্ট</div>
            </div>
          ) : activeTab === "wishlist" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>Wishlist ({wishlistIds.length})</h2>
            </div>
          ) : activeTab === "addresses" ? (
            <form onSubmit={handleUpdateProfile} className="p-card" style={{ maxWidth: 560 }}>
              <h2 style={{ marginTop: 0 }}>Address Book</h2>
              <textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} className="p-textarea" />
              <button type="submit" className="p-btn-dark" style={{ marginTop: 12, padding: "10px 20px" }}>
                Save Address
              </button>
            </form>
          ) : activeTab === "returns" ? (
            <form onSubmit={handleReturnSubmit} className="p-card" style={{ maxWidth: 580, display: "grid", gap: 10 }}>
              <h2 style={{ margin: 0 }}>Returns &amp; Refunds</h2>
              <select value={returnOrderId} onChange={(e) => setReturnOrderId(e.target.value)} className="p-select">
                <option value="">অর্ডার নির্বাচন করুন</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.order_number}>{o.order_number}</option>
                ))}
              </select>
              <textarea rows={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} className="p-textarea" />
              <button type="submit" className="p-btn-dark" style={{ padding: 10 }}>Submit Return Request</button>
            </form>
          ) : activeTab === "wallet" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>My Wallet Summary</h2>
              <div>Total Spent: <strong>৳{stats.totalSpent.toLocaleString("en-BD")}</strong></div>
            </div>
          ) : (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>Customer Support</h2>
              <a href={waHref} target="_blank" rel="noreferrer" className="p-btn-dark" style={{ textDecoration: "none", display: "inline-block" }}>
                Chat on WhatsApp
              </a>
            </div>
          )}

          {selectedOrderDetail && (
            <div onClick={() => setSelectedOrderDetail(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 60 }}>
              <div onClick={(e) => e.stopPropagation()} className="p-card" style={{ maxWidth: 480, width: "100%" }}>
                <h3 style={{ margin: 0 }}>Order #{selectedOrderDetail.order_number}</h3>
                <div style={{ fontSize: 12, marginTop: 10 }}>
                  Status: <strong>{selectedOrderDetail.hub_status || selectedOrderDetail.order_status}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
