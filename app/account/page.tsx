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
  if (s.includes("courier") || s.includes("ship") || s.includes("transit") || s.includes("hub")) {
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

  // Profile form states
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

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

  // Load Admin-controlled Loyalty Rules from /api/settings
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
      const wl = localStorage.getItem("ibro_wishlist");
      if (wl) setWishlistIds(JSON.parse(wl));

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

  // Poll Business Hub / orders DB every 20s for live delivery updates
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      loadOrders(user);
    }, 20000);
    return () => clearInterval(timer);
  }, [user]);

  const handleRefreshFromHub = async () => {
    if (!user) return;
    setRefreshingHub(true);
    setErr("");
    try {
      await loadOrders(user);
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
        created_at: new Date().toISOString(),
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
      setMsg("✅ অ্যাকাউন্ট তৈরি হয়েছে।");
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
      setMsg("✅ লগইন সম্পন্ন হয়েছে।");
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
        if (newPassword.trim()) patch.password_text = newPassword.trim();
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
    setMsg(
      `✅ Order ${returnOrderId}-এর Return/Refund রিকোয়েস্ট গ্রহণ করা হয়েছে।`
    );
    setReturnReason("");
  };

  const handleLogout = () => {
    localStorage.removeItem("ibro_active_customer");
    setUser(null);
    setOrders([]);
    setSelectedOrderDetail(null);
    setMsg("");
    setErr("");
  };

  // Separate counts: Delivered, Cancelled, Returned (never mixed)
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

      if (kind !== "cancelled") {
        totalSpent += Number(o.total || 0);
      }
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
      : d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
  }, [user?.created_at]);

  const customerCode = user ? buildCustomerId(user) : "IBRO-00000";
  const fallbackAvatar =
    "https://ui-avatars.com/api/?name=" +
    encodeURIComponent(fullName || user?.full_name || "Customer") +
    "&background=0F2537&color=D4AF37";

  const copyCode = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setMsg(`📋 কপি হয়েছে: ${val}`);
    } catch {
      setMsg(`ID: ${val}`);
    }
  };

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
            <img
              src={withCacheBust(firstImg, mediaKey)}
              alt={ord.items?.[0]?.name || ord.order_number}
            />
          ) : (
            <span>🧥</span>
          )}
        </div>

        <div className="p-order-meta">
          <div style={{ fontWeight: 700, fontSize: 14, color: NAVY }}>
            Order #{ord.order_number}
          </div>
          <div style={{ fontSize: 11, color: "#6E828B" }}>
            {ord.created_at
              ? new Date(ord.created_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "—"}{" "}
            · {ord.items?.length || 1} Item
            {ord.tracking_code ? ` · ${ord.tracking_code}` : ""}
          </div>
          <div style={{ fontSize: 10, color: "#4B5F69", marginTop: 2 }}>
            Hub Stage: <strong>{TRACKING_STAGES[stageIdx]}</strong>
            {ord.courier_name ? ` (${ord.courier_name})` : ""}
          </div>
        </div>

        <span className="p-status-pill" style={badgeStyle}>
          {effectiveStatus}
        </span>

        <div style={{ fontWeight: 700, fontSize: 14, color: NAVY, minWidth: 72, textAlign: "right" }}>
          ৳{Number(ord.total || 0).toLocaleString("en-BD")}
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => {
              setSelectedOrderDetail(ord);
              setTrackingQuery(ord.tracking_code || ord.order_number);
              setActiveTab("track");
            }}
            className="p-btn-dark"
          >
            Track Parcel →
          </button>
          <button
            type="button"
            onClick={() => setSelectedOrderDetail(ord)}
            className="p-btn-outline"
          >
            View Details
          </button>
        </div>
      </div>
    );
  };

  return (
    <main className="p-shell">
      <style>{`
        .p-shell {
          min-height: 100vh;
          background: ${CREAM};
          color: ${NAVY};
          font-family: 'Hind Siliguri', 'DM Sans', sans-serif;
        }
        .p-layout {
          display: grid;
          grid-template-columns: 245px minmax(0, 1fr);
          min-height: 100vh;
        }
        .p-sidebar {
          background: ${NAVY};
          color: #fff;
          padding: 20px 14px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          border-right: 1px solid #223E55;
        }
        .p-nav-btn {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 12px;
          border: 0;
          background: transparent;
          color: rgba(255,255,255,0.85);
          font-size: 13px;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
          margin-bottom: 4px;
        }
        .p-nav-btn:hover {
          background: rgba(255,255,255,0.08);
        }
        .p-nav-active {
          background: #F2DF9B;
          color: ${NAVY};
          font-weight: 700;
        }
        .p-main {
          padding: 22px 24px 64px;
          max-width: 1320px;
          width: 100%;
          margin: 0 auto;
          box-sizing: border-box;
        }
        .p-top-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) repeat(4, minmax(0, 0.72fr));
          gap: 14px;
        }
        .p-mid-grid {
          display: grid;
          grid-template-columns: 320px minmax(0, 1fr);
          gap: 16px;
          margin-top: 16px;
        }
        .p-bot-grid {
          display: grid;
          grid-template-columns: 320px minmax(0, 1fr);
          gap: 16px;
          margin-top: 16px;
        }
        .p-card {
          background: #fff;
          border: 1px solid #E6DFD3;
          border-radius: 20px;
          padding: 18px;
          box-shadow: 0 2px 10px rgba(15,37,55,0.04);
        }
        .p-stat-card {
          background: #fff;
          border: 1px solid #E6DFD3;
          border-radius: 20px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .p-loyalty-banner {
          background: linear-gradient(135deg, ${NAVY} 0%, #1B3B54 100%);
          color: #fff;
          border-radius: 20px;
          padding: 20px;
          border: 1px solid #2A4F6B;
        }
        .p-track-banner {
          background: linear-gradient(135deg, ${NAVY} 0%, #1A3950 100%);
          color: #fff;
          border-radius: 16px;
          padding: 16px 18px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .p-stepper {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 8px;
          margin-top: 16px;
        }
        .p-step-box {
          text-align: center;
          padding: 8px 6px;
          border-radius: 12px;
          border: 1px solid #E6DFD3;
          background: #FAF7F2;
          font-size: 11px;
          font-weight: 700;
        }
        .p-step-done {
          background: #ECFDF5;
          border-color: #86EFAC;
          color: #166534;
        }
        .p-step-current {
          background: #FEF9E7;
          border-color: ${GOLD};
          color: ${NAVY};
        }
        .p-order-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
          border-radius: 16px;
          background: #FAF7F2;
          border: 1px solid #E6DFD3;
        }
        .p-order-thumb {
          width: 48px;
          height: 56px;
          border-radius: 10px;
          background: #fff;
          border: 1px solid #E6DFD3;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
        }
        .p-order-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .p-order-meta {
          flex: 1;
          min-width: 160px;
        }
        .p-status-pill {
          padding: 4px 10px;
          border-radius: 9999px;
          font-size: 11px;
          font-weight: 700;
        }
        .p-btn-dark {
          background: ${NAVY};
          color: #fff;
          border: 0;
          border-radius: 9999px;
          padding: 7px 13px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .p-btn-outline {
          background: #fff;
          color: ${NAVY};
          border: 1px solid #D8CEBE;
          border-radius: 9999px;
          padding: 7px 12px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .p-input, .p-textarea, .p-select {
          width: 100%;
          box-sizing: border-box;
          padding: 9px 12px;
          border-radius: 12px;
          border: 1px solid #D8CEBE;
          background: #FAF7F2;
          color: ${NAVY};
          font-size: 13px;
        }
        @media (max-width: 1120px) {
          .p-top-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .p-mid-grid, .p-bot-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 820px) {
          .p-layout { grid-template-columns: 1fr; }
          .p-sidebar { flex-direction: row; overflow-x: auto; gap: 8px; padding: 12px; }
          .p-nav-btn { width: auto; white-space: nowrap; margin-bottom: 0; }
          .p-stepper { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>

      <div className="p-layout">
        {/* Sidebar */}
        <aside className="p-sidebar">
          <div>
            <div style={{ padding: "4px 8px 16px", borderBottom: "1px solid rgba(255,255,255,0.12)", marginBottom: 12 }}>
              <Link href="/" style={{ color: GOLD, fontSize: 11, fontWeight: 700, textDecoration: "none" }}>
                ← Storefront
              </Link>
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 700, marginTop: 4 }}>
                IBRO
              </div>
              <div style={{ fontSize: 10, letterSpacing: "0.2em", opacity: 0.75 }}>
                FASHION HOUSE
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
              <button
                type="button"
                onClick={handleLogout}
                className="p-nav-btn"
                style={{ color: "#FCA5A5", marginTop: 6 }}
              >
                <span>↪</span>
                <span>Logout</span>
              </button>
            )}
          </div>

          <div style={{ textAlign: "center", paddingTop: 18, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
            <div style={{ fontFamily: "'Playfair Display', serif", fontStyle: "italic", color: GOLD, fontSize: 15 }}>
              IBRO Fashion House
            </div>
            <div style={{ fontSize: 10, opacity: 0.7, marginTop: 2 }}>
              Synced with IBRO Business Hub
            </div>
          </div>
        </aside>

        {/* Main Content */}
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
                <input required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={mode === "login" ? "Email or Phone" : "Email Address"} className="p-input" />
                {mode === "register" && (
                  <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone Number" className="p-input" />
                )}
                <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="p-input" />
                <button type="submit" className="p-btn-dark" style={{ padding: 12 }}>
                  {mode === "login" ? "Login to Account" : "Create Account"}
                </button>
              </form>
            </div>
          ) : activeTab === "account" ? (
            <>
              {/* Top Row: TikTok-style Profile + 4 Separate Status Cards */}
              <section className="p-top-grid">
                <div className="p-card" style={{ background: "#FFF9EC", borderColor: "#EADBB8" }}>
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <div style={{ position: "relative" }}>
                      <img
                        src={avatarUrl ? withCacheBust(avatarUrl, mediaKey) : fallbackAvatar}
                        alt={user.full_name}
                        style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: `2.5px solid ${GOLD}` }}
                      />
                      <label
                        title="Change Photo"
                        style={{ position: "absolute", right: -2, bottom: -2, width: 26, height: 26, borderRadius: "50%", background: NAVY, color: GOLD, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, cursor: "pointer" }}
                      >
                        📷
                        <input type="file" accept="image/*" onChange={(e) => handleAvatarUpload(e.target.files)} style={{ display: "none" }} />
                      </label>
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 18, fontWeight: 700 }}>
                        {fullName || user.full_name} <span style={{ color: "#2563EB" }}>●</span>
                      </div>
                      <div style={{ fontSize: 12, color: "#4B5F69" }}>{user.email}</div>
                      <div style={{ fontSize: 12, color: "#4B5F69", fontWeight: 600 }}>
                        📞 {phone || user.phone || "—"}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                        <button
                          type="button"
                          onClick={() => copyCode(customerCode)}
                          style={{ background: NAVY, color: GOLD, border: 0, borderRadius: 9999, padding: "2px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
                        >
                          ID: {customerCode} 📋
                        </button>
                        {loyaltyRule.vipEnabled && (
                          <span style={{ background: "#F2DF9B", color: NAVY, borderRadius: 9999, padding: "2px 9px", fontSize: 10, fontWeight: 700 }}>
                            ♛ Premium Customer
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, paddingTop: 12, borderTop: "1px solid #E6DFD3" }}>
                    <div>
                      <span style={{ fontSize: 11, color: "#6E828B" }}>Your Points </span>
                      <strong style={{ fontSize: 17 }}>{stats.loyaltyPoints} Points</strong>
                    </div>
                    <button type="button" onClick={() => setActiveTab("points")} className="p-btn-dark">
                      View Details →
                    </button>
                  </div>
                </div>

                <div className="p-stat-card">
                  <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#DBEAFE", color: "#1D4ED8", display: "flex", alignItems: "center", justifyContent: "center" }}>🛒</div>
                  <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{stats.totalOrders}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#4B5F69" }}>Total Orders</div>
                  <div style={{ fontSize: 10, color: "#15803D", marginTop: 4 }}>মোট অর্ডার</div>
                </div>

                <div className="p-stat-card">
                  <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#DCFCE7", color: "#15803D", display: "flex", alignItems: "center", justifyContent: "center" }}>🚚</div>
                  <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{stats.delivered}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#4B5F69" }}>Delivered</div>
                  <div style={{ fontSize: 10, color: "#15803D", marginTop: 4 }}>ডেলিভারি সম্পন্ন</div>
                </div>

                <div className="p-stat-card">
                  <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#FEE2E2", color: "#B91C1C", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</div>
                  <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{stats.cancelled}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#4B5F69" }}>Cancelled</div>
                  <div style={{ fontSize: 10, color: "#B91C1C", marginTop: 4 }}>ক্যানসেল অর্ডার</div>
                </div>

                <div className="p-stat-card">
                  <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#FFEDD5", color: "#C2410C", display: "flex", alignItems: "center", justifyContent: "center" }}>↩</div>
                  <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{stats.returned}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#4B5F69" }}>Returned</div>
                  <div style={{ fontSize: 10, color: "#C2410C", marginTop: 4 }}>রিটার্ন পার্সেল</div>
                </div>
              </section>

              {/* Middle Row: Loyalty Points + Live Parcel Tracking from Hub */}
              <section className="p-mid-grid">
                <div className="p-loyalty-banner">
                  <div style={{ fontSize: 12, color: GOLD, fontWeight: 700 }}>IBRO Loyalty Rewards</div>
                  <div style={{ fontSize: 30, fontWeight: 700, marginTop: 6 }}>
                    {stats.loyaltyPoints}{" "}
                    <span style={{ fontSize: 15, opacity: 0.85 }}>/ {stats.nextRewardThreshold}</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 9999, background: "rgba(255,255,255,0.16)", marginTop: 12, overflow: "hidden" }}>
                    <div style={{ width: `${stats.progressPct}%`, height: "100%", background: GOLD }} />
                  </div>
                  <div style={{ fontSize: 12, marginTop: 10, opacity: 0.92 }}>
                    পরবর্তী রিওয়ার্ডের জন্য আরও <strong>{stats.pointsToNext}</strong> পয়েন্ট প্রয়োজন।
                  </div>
                  <div style={{ fontSize: 11, color: "#F2DF9B", marginTop: 6 }}>
                    নিয়ম: প্রতি ১০০ টাকায় {loyaltyRule.pointsPer100Tk} পয়েন্ট · {loyaltyRule.couponLabel}
                  </div>
                </div>

                <div className="p-card">
                  <div className="p-track-banner">
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>📍 Track Your Parcel (Live Hub Sync)</div>
                      <div style={{ fontSize: 11, opacity: 0.8 }}>
                        IBRO Business Hub থেকে Webhook/API-তে ডেলিভারি আপডেট হলে এখানে লাইভ দেখাবে
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="button" onClick={handleRefreshFromHub} disabled={refreshingHub} className="p-btn-outline">
                        {refreshingHub ? "Refreshing..." : "🔄 Refresh Hub"}
                      </button>
                      <button type="button" onClick={() => setActiveTab("orders")} className="p-btn-outline">
                        View All Orders →
                      </button>
                    </div>
                  </div>

                  <div style={{ marginTop: 12 }}>
                    <input
                      value={trackingQuery}
                      onChange={(e) => setTrackingQuery(e.target.value)}
                      placeholder="Enter Order ID or Tracking Number..."
                      className="p-input"
                    />
                  </div>

                  <div className="p-stepper">
                    {TRACKING_STAGES.map((stage, idx) => {
                      const activeStatus = trackedOrder?.hub_status || trackedOrder?.order_status || "Order Placed";
                      const activeIdx = trackedOrder ? getStageIndex(activeStatus) : 0;
                      const isDone = trackedOrder ? idx < activeIdx : false;
                      const isCurrent = trackedOrder ? idx === activeIdx : idx === 0;
                      return (
                        <div
                          key={stage}
                          className={`p-step-box ${isDone ? "p-step-done" : isCurrent ? "p-step-current" : ""}`}
                        >
                          <div>{isDone ? "✓" : isCurrent ? "🚚" : "○"}</div>
                          <div style={{ marginTop: 3 }}>{stage}</div>
                        </div>
                      );
                    })}
                  </div>

                  {trackedOrder && (
                    <div style={{ marginTop: 10, fontSize: 12, color: "#4B5F69", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
                      <span>
                        Active: <strong>{trackedOrder.order_number}</strong>
                        {trackedOrder.tracking_code ? ` · Tracking: ${trackedOrder.tracking_code}` : ""}
                      </span>
                      <span>
                        Hub Status: <strong>{trackedOrder.hub_status || trackedOrder.order_status}</strong>
                      </span>
                    </div>
                  )}
                </div>
              </section>

              {/* Bottom Row: Quick Info & Edit + Recent Orders */}
              <section className="p-bot-grid">
                <form onSubmit={handleUpdateProfile} className="p-card" style={{ display: "grid", gap: 10 }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>ⓘ Quick Info &amp; Edit</div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                    <span style={{ color: "#6E828B" }}>Last Order</span>
                    <strong>{stats.lastOrderDate}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                    <span style={{ color: "#6E828B" }}>Member Since</span>
                    <strong>{memberSince}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, paddingBottom: 8, borderBottom: "1px solid #EAE3D9" }}>
                    <span style={{ color: "#6E828B" }}>Total Spent</span>
                    <strong>৳{stats.totalSpent.toLocaleString("en-BD")}</strong>
                  </div>

                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Name" className="p-input" />
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="p-input" />
                  <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery Address" className="p-textarea" />
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New Password (ঐচ্ছিক)" className="p-input" />
                  <button type="submit" disabled={saving || uploadingAvatar} className="p-btn-dark" style={{ padding: 10 }}>
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </form>

                <div className="p-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>🛍 Recent Orders</div>
                    <button type="button" onClick={() => setActiveTab("orders")} className="p-btn-outline">
                      View All Orders →
                    </button>
                  </div>

                  {loadingOrders ? (
                    <p style={{ fontSize: 13, color: "#6E828B" }}>Loading orders...</p>
                  ) : orders.length === 0 ? (
                    <div style={{ textAlign: "center", padding: 32, background: CREAM, borderRadius: 16, fontSize: 13, color: "#6E828B" }}>
                      আপনার কোনো অর্ডার পাওয়া যায়নি।
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 10 }}>
                      {orders.slice(0, 5).map(renderOrderCard)}
                    </div>
                  )}
                </div>
              </section>
            </>
          ) : activeTab === "orders" ? (
            <div className="p-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <h2 style={{ margin: 0, fontSize: 20 }}>My Orders ({orders.length})</h2>
                <button type="button" onClick={handleRefreshFromHub} className="p-btn-outline">
                  🔄 Refresh Hub
                </button>
              </div>
              <div style={{ display: "grid", gap: 10 }}>
                {orders.length === 0 ? (
                  <p style={{ fontSize: 13, color: "#6E828B" }}>কোনো অর্ডার নেই।</p>
                ) : (
                  orders.map(renderOrderCard)
                )}
              </div>
            </div>
          ) : activeTab === "track" ? (
            <div className="p-card">
              <div className="p-track-banner">
                <div>
                  <h2 style={{ margin: 0, fontSize: 20 }}>Live Parcel Tracking</h2>
                  <div style={{ fontSize: 12, opacity: 0.85 }}>
                    Order ID বা Tracking Number দিয়ে হাব থেকে লাইভ স্ট্যাটাস দেখুন
                  </div>
                </div>
                <button type="button" onClick={handleRefreshFromHub} disabled={refreshingHub} className="p-btn-outline">
                  {refreshingHub ? "Refreshing..." : "🔄 Refresh Hub"}
                </button>
              </div>
              <div style={{ marginTop: 14 }}>
                <input
                  value={trackingQuery}
                  onChange={(e) => setTrackingQuery(e.target.value)}
                  placeholder="Order ID / Tracking Number..."
                  className="p-input"
                />
              </div>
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
              {trackedOrder && (
                <div style={{ marginTop: 16, padding: 14, borderRadius: 14, background: CREAM, fontSize: 13 }}>
                  <strong>Order #{trackedOrder.order_number}</strong> · Hub Status:{" "}
                  <strong>{trackedOrder.hub_status || trackedOrder.order_status}</strong> · Courier:{" "}
                  <strong>{trackedOrder.courier_name || "Business Hub"}</strong>
                </div>
              )}
            </div>
          ) : activeTab === "points" ? (
            <div className="p-loyalty-banner">
              <div style={{ fontSize: 13, color: GOLD, fontWeight: 700 }}>IBRO Loyalty Rewards</div>
              <div style={{ fontSize: 34, fontWeight: 700, marginTop: 6 }}>{stats.loyaltyPoints} Points</div>
              <div style={{ fontSize: 13, marginTop: 6 }}>
                পরবর্তী রিওয়ার্ডের জন্য আরও <strong>{stats.pointsToNext}</strong> পয়েন্ট প্রয়োজন।
              </div>
              <div style={{ fontSize: 12, marginTop: 10, opacity: 0.9 }}>
                • প্রতি ১০০ টাকা কেনাকাটায় {loyaltyRule.pointsPer100Tk} পয়েন্ট
                <br />• {loyaltyRule.nextRewardThreshold} পয়েন্টে {loyaltyRule.couponLabel}
              </div>
            </div>
          ) : activeTab === "wishlist" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>Wishlist ({wishlistIds.length})</h2>
              {wishlistIds.length === 0 ? (
                <p style={{ fontSize: 13, color: "#6E828B" }}>উইশলিস্ট খালি।</p>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {wishlistIds.map((id) => (
                    <span key={id} style={{ background: CREAM, border: "1px solid #E6DFD3", padding: "6px 12px", borderRadius: 9999, fontSize: 12 }}>
                      Product ID: {id}
                    </span>
                  ))}
                </div>
              )}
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
                  <option key={o.id} value={o.order_number}>
                    {o.order_number} ({o.hub_status || o.order_status})
                  </option>
                ))}
              </select>
              <textarea rows={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Return বা Refund-এর কারণ লিখুন..." className="p-textarea" />
              <button type="submit" className="p-btn-dark" style={{ padding: 10 }}>
                Submit Return Request
              </button>
            </form>
          ) : activeTab === "wallet" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>My Wallet Summary</h2>
              <div style={{ fontSize: 14 }}>
                Total Spent (excl. Cancelled): <strong>৳{stats.totalSpent.toLocaleString("en-BD")}</strong>
              </div>
              <div style={{ fontSize: 12, color: "#6E828B", marginTop: 6 }}>
                Note: Cancelled অর্ডার মোট খরচে যুক্ত হয় না; Returned পার্সেল আলাদাভাবে ট্র্যাক করা হয়।
              </div>
            </div>
          ) : (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>Customer Support</h2>
              <p style={{ fontSize: 13, color: "#4B5F69" }}>
                আপনার Customer ID <strong>{customerCode}</strong>সহ WhatsApp বা Support টিমে যোগাযোগ করুন।
              </p>
              <Link href="/" className="p-btn-dark" style={{ textDecoration: "none", display: "inline-block" }}>
                Back to Storefront
              </Link>
            </div>
          )}

          {/* Order Detail Modal */}
          {selectedOrderDetail && (
            <div
              onClick={() => setSelectedOrderDetail(null)}
              style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 60 }}
            >
              <div onClick={(e) => e.stopPropagation()} className="p-card" style={{ maxWidth: 480, width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ margin: 0 }}>Order #{selectedOrderDetail.order_number}</h3>
                  <button type="button" onClick={() => setSelectedOrderDetail(null)} className="p-btn-outline">✕</button>
                </div>
                <div style={{ fontSize: 12, color: "#4B5F69", marginTop: 10, display: "grid", gap: 6 }}>
                  <div>Status: <strong>{selectedOrderDetail.hub_status || selectedOrderDetail.order_status}</strong></div>
                  <div>Payment: <strong>{selectedOrderDetail.payment_method || "—"}</strong> · TrxID: <strong>{selectedOrderDetail.transaction_id || "—"}</strong></div>
                  <div>Address: <strong>{selectedOrderDetail.delivery_address || address || "—"}</strong></div>
                  <div>Total: <strong>৳{Number(selectedOrderDetail.total || 0).toLocaleString("en-BD")}</strong></div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
