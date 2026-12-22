"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseClient } from "@/lib/supabase";
import { buildWhatsAppLink } from "@/lib/phone";
import {
  AuthModalOrPage,
  type AuthCustomerProfile,
} from "@/components/AuthModalOrPage";
import {
  CustomerProfileView,
  type CustomerProfileData,
} from "@/components/CustomerProfileView";
import {
  buildCustomerId,
  classifyOrderStatus,
  getStageIndex,
  TRACKING_STAGES,
  withCacheBust,
} from "@/lib/utils";

interface CustomerProfile extends CustomerProfileData {
  whatsapp_number?: string;
  address?: string;
  avatar_url?: string;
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
  | "profile"
  | "orders"
  | "track"
  | "wallet"
  | "points"
  | "wishlist"
  | "addresses"
  | "returns"
  | "support";

const INK = "#142634";
const GOLD = "#C8A24A";
const CREAM = "#F8F6F1";

const SIDEBAR_ITEMS: { key: SidebarTab; label: string; icon: string }[] = [
  { key: "account", label: "My Account", icon: "👤" },
  { key: "profile", label: "Profile & Edit", icon: "✏️" },
  { key: "orders", label: "My Orders", icon: "📦" },
  { key: "track", label: "Track Parcel", icon: "🚚" },
  { key: "wallet", label: "My Wallet", icon: "💳" },
  { key: "points", label: "My Points", icon: "⭐" },
  { key: "wishlist", label: "Wishlist", icon: "🤍" },
  { key: "addresses", label: "Address Book", icon: "📍" },
  { key: "returns", label: "Returns & Refunds", icon: "↩️" },
  { key: "support", label: "Support", icon: "🎧" },
];

export default function AccountPage() {
  const [activeTab, setActiveTab] = useState<SidebarTab>("account");
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [initialAuthEmail, setInitialAuthEmail] = useState("");
  const [showResetNotice, setShowResetNotice] = useState(false);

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
  const [mediaKey, setMediaKey] = useState<number>(() => Date.now());
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [address, setAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");

  const [returnOrderId, setReturnOrderId] = useState("");
  const [returnReason, setReturnReason] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qEmail = (params.get("email") || "").trim().toLowerCase();
    const isReset = params.get("reset") === "1";
    if (qEmail) setInitialAuthEmail(qEmail);
    if (isReset) setShowResetNotice(true);
  }, []);

  useEffect(() => {
    const linkId = "ibro-account-fonts";
    if (typeof document !== "undefined" && !document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Hind+Siliguri:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    fetch("/api/settings")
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
        .select(
          "id, order_number, tracking_code, courier_name, hub_status, total, advance_amount, payment_method, transaction_id, order_status, payment_status, delivery_address, created_at, updated_at, phone, customer_email, customer_id, items"
        )
        .eq("customer_id", authUserId)
        .order("created_at", { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data)) {
        setOrders(data as OrderRow[]);
      }
    } catch {
      // ignore
    } finally {
      setLoadingOrders(false);
    }
  };

  const applyProfileState = (nextProfile: CustomerProfile) => {
    const code = buildCustomerId(nextProfile);
    const merged: CustomerProfile = { ...nextProfile, customer_code: code };
    setUser(merged);
    setFullName(merged.full_name || "");
    setPhone(merged.phone || "");
    setWhatsappNumber(merged.whatsapp_number || "");
    setAddress(merged.address || "");
    setAvatarUrl(merged.avatar_url || "");
  };

  const hydrateFromSupabaseSession = async (skipOrders = false) => {
    try {
      const supabase = getSupabaseClient();
      if (!supabase) {
        setUser(null);
        return;
      }
      const { data } = await supabase.auth.getUser();
      const authUser = data.user;
      if (!authUser) {
        setUser(null);
        return;
      }

      const { data: prof } = await supabase
        .from("customer_profiles")
        .select(
          "id, full_name, email, phone, whatsapp_number, address, avatar_url, email_verified, whatsapp_verified, account_status, created_at"
        )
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
        email_verified: Boolean(prof?.email_verified ?? authUser.email_confirmed_at),
        whatsapp_verified: Boolean(prof?.whatsapp_verified),
        account_status: prof?.account_status || "active",
        created_at: prof?.created_at || authUser.created_at,
      };
      applyProfileState(merged);
      if (!skipOrders) {
        void loadOrders(authUser.id);
      }
    } catch {
      setUser(null);
    } finally {
      setCheckingSession(false);
    }
  };

  useEffect(() => {
    try {
      const wl = localStorage.getItem("ibro_wishlist");
      if (wl) setWishlistIds(JSON.parse(wl));
    } catch {
      // ignore
    }
    void hydrateFromSupabaseSession(false);

    const supabase = getSupabaseClient();
    if (!supabase) return;
    let lastHydratedUserId: string | null = null;

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        lastHydratedUserId = null;
        setUser(null);
        setOrders([]);
        setCheckingSession(false);
      } else if (event === "SIGNED_IN") {
        const nextId = session?.user?.id || null;
        if (nextId && nextId !== lastHydratedUserId) {
          lastHydratedUserId = nextId;
          void hydrateFromSupabaseSession(false);
        }
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void loadOrders(user.id);
    }, 60000);
    return () => clearInterval(timer);
  }, [user?.id]);

  const handleAuthSuccess = (profile: AuthCustomerProfile) => {
    applyProfileState({
      id: profile.id,
      full_name: profile.full_name,
      email: profile.email,
      phone: profile.phone,
      whatsapp_number: profile.whatsapp_number || "",
      address: "",
      avatar_url: "",
      email_verified: profile.email_verified,
      whatsapp_verified: profile.whatsapp_verified,
      account_status: profile.account_status || "active",
    });
    setCheckingSession(false);
    setErr("");
    setMsg("✅ অ্যাকাউন্টে প্রবেশ সম্পন্ন হয়েছে।");
    void loadOrders(profile.id);
  };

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
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.url) {
        setErr(data.error || "ছবি আপলোড ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।");
        return;
      }

      setMediaKey(stamp);
      setAvatarUrl(withCacheBust(data.url, stamp));
      setMsg("✅ প্রোফাইল ছবি আপলোড হয়েছে। সেভ করতে Save Changes চাপুন।");
    } catch {
      setErr("ছবি আপলোড করতে সমস্যা হয়েছে।");
    } finally {
      setUploadingAvatar(false);
    }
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

      const cleanAvatar =
        avatarUrl && !avatarUrl.startsWith("data:") ? avatarUrl.trim() : null;
      const payload = {
        full_name: fullName.trim() || user.full_name,
        phone: phone.trim() || user.phone,
        whatsapp_number: (whatsappNumber || phone).trim() || null,
        address: address.trim() || null,
        avatar_url: cleanAvatar,
      };

      const { error } = await supabase
        .from("customer_profiles")
        .update(payload)
        .eq("id", user.id);

      if (error) {
        setErr(error.message);
        return;
      }

      applyProfileState({
        ...user,
        full_name: payload.full_name,
        phone: payload.phone,
        whatsapp_number: payload.whatsapp_number || "",
        address: payload.address || "",
        avatar_url: cleanAvatar || "",
      });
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
    "&background=FAF7F2&color=142634";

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
          <div style={{ fontWeight: 700, fontSize: 14, color: INK }}>
            Order #{ord.order_number}
          </div>
          <div style={{ fontSize: 11, color: "#64748B" }}>
            Hub Stage: <strong>{TRACKING_STAGES[stageIdx]}</strong>
            {ord.tracking_code ? ` • Tracking: ${ord.tracking_code}` : ""}
          </div>
        </div>
        <span className="p-status-pill" style={badgeStyle}>
          {effectiveStatus}
        </span>
        <div style={{ fontWeight: 700, fontSize: 14, color: INK }}>
          ৳{Number(ord.total || 0).toLocaleString("en-BD")}
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedOrderDetail(ord);
            setActiveTab("track");
          }}
          className="p-btn-light"
        >
          Track Parcel →
        </button>
      </div>
    );
  };

  return (
    <main className="p-shell">
      <style>{`
        .p-shell { min-height: 100vh; background: #FFFFFF; color: ${INK}; font-family: 'Hind Siliguri', 'DM Sans', sans-serif; }
        .p-layout { display: grid; grid-template-columns: 276px minmax(0, 1fr); min-height: 100vh; }
        .p-sidebar { background: ${CREAM}; border-right: 1px solid #EAE3D5; color: ${INK}; padding: 18px 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
        .p-profile-col { background: #FFFFFF; border: 1px solid #E6DFD3; border-radius: 18px; padding: 12px; margin-bottom: 12px; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
        .p-profile-col:hover { border-color: ${GOLD}; box-shadow: 0 6px 18px -12px rgba(20,38,52,.25); }
        .p-nav-btn { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 12px; border: 1px solid transparent; background: transparent; color: #334155; font-size: 13px; font-weight: 600; text-align: left; cursor: pointer; margin-bottom: 4px; }
        .p-nav-btn:hover { background: #FFFFFF; border-color: #EAE3D5; color: ${INK}; }
        .p-nav-active { background: #FFFFFF; border-color: ${GOLD}; color: ${INK}; font-weight: 700; box-shadow: 0 4px 12px -8px rgba(20,38,52,.2); }
        .p-main { padding: 22px 24px 64px; max-width: 1320px; width: 100%; margin: 0 auto; box-sizing: border-box; background: #FFFFFF; }
        .p-top-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) repeat(4, minmax(0, 0.72fr)); gap: 14px; }
        .p-mid-grid, .p-bot-grid { display: grid; grid-template-columns: 325px minmax(0, 1fr); gap: 16px; margin-top: 16px; }
        .p-card { background: #FFFFFF; border: 1px solid #EAE3D5; border-radius: 20px; padding: 18px; box-shadow: 0 8px 24px -20px rgba(20,38,52,.18); }
        .p-stat-card { background: #FFFFFF; border: 1px solid #EAE3D5; border-radius: 20px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; }
        .p-loyalty-banner { background: linear-gradient(160deg, #FFFDF8 0%, #F7EFE0 100%); border: 1px solid #E5D5B2; color: ${INK}; border-radius: 20px; padding: 20px; }
        .p-track-banner { background: ${CREAM}; border: 1px solid #EAE3D5; color: ${INK}; border-radius: 16px; padding: 16px 18px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
        .p-stepper { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
        .p-step-box { text-align: center; padding: 8px 6px; border-radius: 12px; border: 1px solid #EAE3D5; background: ${CREAM}; font-size: 11px; font-weight: 700; }
        .p-step-done { background: #ECFDF5; border-color: #86EFAC; color: #166534; }
        .p-step-current { background: #FFF8E7; border-color: ${GOLD}; color: ${INK}; }
        .p-order-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; background: ${CREAM}; border: 1px solid #EAE3D5; }
        .p-order-thumb { width: 48px; height: 56px; border-radius: 10px; background: #FFFFFF; border: 1px solid #EAE3D5; overflow: hidden; display: flex; align-items: center; justify-content: center; }
        .p-order-thumb img { width: 100%; height: 100%; object-fit: cover; }
        .p-order-meta { flex: 1; min-width: 160px; }
        .p-status-pill { padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 700; }
        .p-btn-light { background: #FFFFFF; color: ${INK}; border: 1px solid ${GOLD}; border-radius: 9999px; padding: 7px 13px; font-size: 11px; font-weight: 700; cursor: pointer; }
        .p-btn-light:hover { background: #FFF8E7; }
        .p-btn-outline { background: #FFFFFF; color: ${INK}; border: 1px solid #D8CEBE; border-radius: 9999px; padding: 7px 12px; font-size: 11px; font-weight: 700; cursor: pointer; }
        .p-input, .p-textarea, .p-select { width: 100%; box-sizing: border-box; padding: 9px 12px; border-radius: 12px; border: 1px solid #DFD5C5; background: ${CREAM}; color: ${INK}; font-size: 13px; }
        @media (max-width: 1120px) { .p-top-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .p-mid-grid, .p-bot-grid { grid-template-columns: 1fr; } }
        @media (max-width: 820px) { .p-layout { grid-template-columns: 1fr; } .p-sidebar { border-right: 0; border-bottom: 1px solid #EAE3D5; } }
      `}</style>

      <div className="p-layout">
        <aside className="p-sidebar">
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "2px 6px 12px", borderBottom: "1px solid #EAE3D5", marginBottom: 12 }}>
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, fontWeight: 700, color: INK }}>
                IBRO
              </div>
              <Link href="/" style={{ color: "#8D6A1D", fontSize: 11.5, fontWeight: 700, textDecoration: "none" }}>
                ← Storefront
              </Link>
            </div>

            {user ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setActiveTab("profile")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setActiveTab("profile");
                }}
                className="p-profile-col"
                title="Click to visit & edit full profile"
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <img
                    src={avatarUrl ? withCacheBust(avatarUrl, mediaKey) : fallbackAvatar}
                    alt={fullName || user.full_name}
                    style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", border: `2px solid ${GOLD}`, flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: INK, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {fullName || user.full_name}
                    </div>
                    <div style={{ fontSize: 11, color: "#64748B", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {user.email}
                    </div>
                    <div style={{ marginTop: 4, display: "inline-block", fontSize: 10, fontWeight: 700, color: "#8D6A1D", background: "#FFF8E7", border: "1px solid #EAD8AF", borderRadius: 9999, padding: "1px 7px" }}>
                      ID: {customerCode}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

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
              <button type="button" onClick={handleLogout} className="p-nav-btn" style={{ color: "#B91C1C", marginTop: 6 }}>
                <span>↪</span>
                <span>Logout</span>
              </button>
            )}
          </div>
          <div style={{ textAlign: "center", fontSize: 11, color: "#64748B" }}>IBRO Fashion House</div>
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

          {checkingSession ? (
            <div className="p-card" style={{ maxWidth: 460, margin: "40px auto", textAlign: "center" }}>
              Session যাচাই করা হচ্ছে...
            </div>
          ) : !user ? (
            <AuthModalOrPage
              defaultMode="login"
              initialEmail={initialAuthEmail}
              resetNotice={showResetNotice}
              onSuccess={handleAuthSuccess}
            />
          ) : activeTab === "profile" ? (
            <CustomerProfileView
              profile={{ ...user, full_name: fullName || user.full_name, phone, whatsapp_number: whatsappNumber, address, avatar_url: avatarUrl }}
              onUpdated={(updated) => {
                applyProfileState(updated as CustomerProfile);
                setMediaKey(Date.now());
                setMsg("✅ প্রোফাইল তথ্য আপডেট হয়েছে।");
              }}
              onLogout={handleLogout}
            />
          ) : activeTab === "account" ? (
            <>
              <section className="p-top-grid">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveTab("profile")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setActiveTab("profile");
                  }}
                  className="p-card"
                  style={{ background: "#FFFDF8", borderColor: "#E5D5B2", cursor: "pointer" }}
                >
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <img
                      src={avatarUrl ? withCacheBust(avatarUrl, mediaKey) : fallbackAvatar}
                      alt={user.full_name}
                      style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: `2.5px solid ${GOLD}` }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 18, fontWeight: 700 }}>{fullName || user.full_name}</span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: "#8D6A1D", background: "#FFF8E7", border: "1px solid #E5D5B2", borderRadius: 9999, padding: "2px 8px" }}>
                          ✏️ Edit Profile
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "#4B5F69" }}>{user.email}</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6, fontSize: 10, fontWeight: 700 }}>
                        <span style={{ background: "#FFF8E7", color: "#8D6A1D", border: "1px solid #E5D5B2", borderRadius: 9999, padding: "2px 8px" }}>
                          ID: {customerCode}
                        </span>
                        <span style={{ background: "#DCFCE7", color: "#15803D", borderRadius: 9999, padding: "2px 8px" }}>
                          Email: {user.email_verified ? "Verified" : "Unverified"}
                        </span>
                        <span style={{ background: user.whatsapp_verified ? "#DCFCE7" : "#FEF3C7", color: user.whatsapp_verified ? "#15803D" : "#92400E", borderRadius: 9999, padding: "2px 8px" }}>
                          WA: {user.whatsapp_verified ? "Verified" : "Unverified"}
                        </span>
                      </div>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        style={{ display: "inline-block", marginTop: 6, fontSize: 11, fontWeight: 700, color: "#15803D" }}
                      >
                        WhatsApp Chat →
                      </a>
                    </div>
                  </div>
                </div>

                <div className="p-stat-card">
                  <div>🛒</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.totalOrders}</div>
                  <div style={{ fontSize: 12, color: "#64748B" }}>Total Orders</div>
                </div>
                <div className="p-stat-card">
                  <div>🚚</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.delivered}</div>
                  <div style={{ fontSize: 12, color: "#64748B" }}>Delivered</div>
                </div>
                <div className="p-stat-card">
                  <div>✕</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.cancelled}</div>
                  <div style={{ fontSize: 12, color: "#64748B" }}>Cancelled</div>
                </div>
                <div className="p-stat-card">
                  <div>↩</div>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{stats.returned}</div>
                  <div style={{ fontSize: 12, color: "#64748B" }}>Returned</div>
                </div>
              </section>

              <section className="p-mid-grid">
                <div className="p-loyalty-banner">
                  <div style={{ fontSize: 12, color: "#8D6A1D", fontWeight: 700 }}>
                    {loyaltyRule.vipEnabled ? "IBRO VIP Loyalty Rewards" : "IBRO Loyalty Rewards"}
                  </div>
                  <div style={{ fontSize: 30, fontWeight: 700, marginTop: 6 }}>
                    {stats.loyaltyPoints} <span style={{ fontSize: 15, color: "#64748B" }}>/ {stats.nextRewardThreshold}</span>
                  </div>
                  <div style={{ height: 8, borderRadius: 9999, background: "#E6DEC9", marginTop: 12, overflow: "hidden" }}>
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
                      <div style={{ fontSize: 11, color: "#64748B" }}>Member since {memberSince}</div>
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
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontWeight: 700, fontSize: 16 }}>ⓘ Quick Info &amp; Edit</span>
                    <button type="button" onClick={() => setActiveTab("profile")} className="p-btn-outline">
                      Full Profile →
                    </button>
                  </div>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Name" className="p-input" />
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="p-input" />
                  <input value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="WhatsApp Number" className="p-input" />
                  <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery Address" className="p-textarea" />
                  <label className="p-btn-outline" style={{ textAlign: "center" }}>
                    {uploadingAvatar ? "Uploading..." : "Upload Avatar"}
                    <input type="file" accept="image/*" onChange={(e) => void handleAvatarUpload(e.target.files)} style={{ display: "none" }} />
                  </label>
                  <button type="submit" disabled={saving || uploadingAvatar} className="p-btn-light" style={{ padding: 10 }}>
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
              <input
                value={trackingQuery}
                onChange={(e) => setTrackingQuery(e.target.value)}
                placeholder="Enter Order ID or Tracking Number..."
                className="p-input"
              />
              {trackedOrder ? (
                <div style={{ marginTop: 12, fontSize: 13 }}>
                  <strong>Order #{trackedOrder.order_number}</strong> • Status:{" "}
                  <strong>{trackedOrder.hub_status || trackedOrder.order_status}</strong>
                  {trackedOrder.tracking_code ? ` • Tracking: ${trackedOrder.tracking_code}` : ""}
                </div>
              ) : (
                <div style={{ marginTop: 12, fontSize: 13, color: "#64748B" }}>
                  কোনো অর্ডার ম্যাচ করেনি।
                </div>
              )}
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
              <div style={{ fontSize: 12, marginTop: 6 }}>• প্রতি ১০০ টাকায় {loyaltyRule.pointsPer100Tk} পয়েন্ট • {loyaltyRule.couponLabel}</div>
            </div>
          ) : activeTab === "wishlist" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>Wishlist ({wishlistIds.length})</h2>
            </div>
          ) : activeTab === "addresses" ? (
            <form onSubmit={handleUpdateProfile} className="p-card" style={{ maxWidth: 560 }}>
              <h2 style={{ marginTop: 0 }}>Address Book</h2>
              <textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} className="p-textarea" />
              <button type="submit" disabled={saving} className="p-btn-light" style={{ marginTop: 12, padding: "10px 20px" }}>
                {saving ? "Saving..." : "Save Address"}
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
              <textarea rows={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="রিটার্নের কারণ লিখুন..." className="p-textarea" />
              <button type="submit" className="p-btn-light" style={{ padding: 10 }}>Submit Return Request</button>
            </form>
          ) : activeTab === "wallet" ? (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>My Wallet Summary</h2>
              <div>Total Spent: <strong>৳{stats.totalSpent.toLocaleString("en-BD")}</strong></div>
            </div>
          ) : (
            <div className="p-card">
              <h2 style={{ marginTop: 0 }}>Customer Support</h2>
              <a href={waHref} target="_blank" rel="noreferrer" className="p-btn-light" style={{ textDecoration: "none", display: "inline-block" }}>
                Chat on WhatsApp
              </a>
            </div>
          )}

          {selectedOrderDetail && (
            <div onClick={() => setSelectedOrderDetail(null)} style={{ position: "fixed", inset: 0, background: "rgba(20,38,52,0.28)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 60 }}>
              <div onClick={(e) => e.stopPropagation()} className="p-card" style={{ maxWidth: 480, width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ margin: 0 }}>Order #{selectedOrderDetail.order_number}</h3>
                  <button type="button" onClick={() => setSelectedOrderDetail(null)} className="p-btn-outline">
                    Close
                  </button>
                </div>
                <div style={{ fontSize: 12, marginTop: 10 }}>
                  Status: <strong>{selectedOrderDetail.hub_status || selectedOrderDetail.order_status}</strong>
                </div>
                {selectedOrderDetail.tracking_code ? (
                  <div style={{ fontSize: 12, marginTop: 6 }}>
                    Tracking Code: <strong>{selectedOrderDetail.tracking_code}</strong>
                  </div>
                ) : null}
                {selectedOrderDetail.payment_method ? (
                  <div style={{ fontSize: 12, marginTop: 6 }}>
                    Payment: <strong>{selectedOrderDetail.payment_method}</strong> ({selectedOrderDetail.payment_status})
                  </div>
                ) : null}
                {selectedOrderDetail.delivery_address ? (
                  <div style={{ fontSize: 12, marginTop: 6 }}>
                    Address: <strong>{selectedOrderDetail.delivery_address}</strong>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
