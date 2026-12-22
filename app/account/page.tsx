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
  buildCustomerId,
  classifyOrderStatus,
  getStageIndex,
  TRACKING_STAGES,
  withCacheBust,
} from "@/lib/utils";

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
  delivery_charge?: number;
  image_url?: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  tracking_code?: string;
  courier_name?: string;
  courier_tracking_url?: string;
  hub_status?: string;
  total: number;
  delivery_charge?: number;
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

interface AddressRow {
  id: string;
  full_name: string;
  phone: string;
  alt_phone?: string;
  division: string;
  district: string;
  upazila: string;
  full_address: string;
  postal_code?: string;
  is_default?: boolean;
}

interface ReviewRow {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_image?: string;
  rating: number;
  comment: string;
  photos?: string[];
  verified_buyer?: boolean;
  created_at: string;
}

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

interface SupportMessageRow {
  id: string;
  customer_id: string;
  customer_code: string;
  sender: "customer" | "agent";
  message: string;
  created_at: string;
}

type NavTab =
  | "profile"
  | "dashboard"
  | "orders"
  | "track"
  | "reviews"
  | "wishlist"
  | "addresses"
  | "points"
  | "notifications"
  | "settings"
  | "support"
  | "chat";

const FOREST = "#0F3D2E";
const FOREST_DARK = "#0A2A20";
const CREAM = "#F5F3EC";
const GOLD = "#C8A24A";

const NAV_ITEMS: { key: NavTab; label: string; icon: string }[] = [
  { key: "profile", label: "My Profile", icon: "👤" },
  { key: "dashboard", label: "Dashboard", icon: "📊" },
  { key: "orders", label: "My Orders", icon: "🛍" },
  { key: "track", label: "Track Package", icon: "📍" },
  { key: "reviews", label: "My Reviews", icon: "⭐" },
  { key: "wishlist", label: "Wishlist", icon: "🤍" },
  { key: "addresses", label: "Address Book", icon: "📌" },
  { key: "points", label: "My Points", icon: "🎁" },
  { key: "notifications", label: "Notifications", icon: "🔔" },
  { key: "settings", label: "Settings", icon: "⚙️" },
  { key: "support", label: "Customer Support", icon: "🎧" },
  { key: "chat", label: "Support Chat", icon: "💬" },
];

export default function AccountPage() {
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [initialAuthEmail, setInitialAuthEmail] = useState("");
  const [showResetNotice, setShowResetNotice] = useState(false);

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [orderFilter, setOrderFilter] = useState<string>("all");
  const [selectedOrder, setSelectedOrder] = useState<OrderRow | null>(null);
  const [trackingQuery, setTrackingQuery] = useState("");

  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [reviewOrderId, setReviewOrderId] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([]);

  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<AddressRow[]>([]);
  const [addrForm, setAddrForm] = useState({
    full_name: "",
    phone: "",
    alt_phone: "",
    division: "Dhaka",
    district: "Dhaka",
    upazila: "",
    full_address: "",
    postal_code: "",
    is_default: true,
  });

  const [pointsRedeemed, setPointsRedeemed] = useState(0);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [chatMessages, setChatMessages] = useState<SupportMessageRow[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const [emailPrefs, setEmailPrefs] = useState(true);
  const [notifPrefs, setNotifPrefs] = useState(true);
  const [newPassword, setNewPassword] = useState("");
  const [deleteReason, setDeleteReason] = useState("");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [address, setAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [mediaKey, setMediaKey] = useState<number>(() => Date.now());
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const p = new URLSearchParams(window.location.search);
    if (p.get("email")) setInitialAuthEmail(String(p.get("email")).toLowerCase());
    if (p.get("reset") === "1") setShowResetNotice(true);
  }, []);

  const loadOrders = async (uid: string) => {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { data } = await sb
      .from("orders")
      .select("*")
      .eq("customer_id", uid)
      .order("created_at", { ascending: false })
      .limit(100);
    if (Array.isArray(data)) setOrders(data as OrderRow[]);
  };

  const loadSecondaryData = async (uid: string) => {
    const sb = getSupabaseClient();
    if (!sb) return;
    const [addrRes, revRes, notifRes] = await Promise.all([
      sb.from("customer_addresses").select("*").eq("customer_id", uid).order("is_default", { ascending: false }),
      sb.from("product_reviews").select("*").eq("customer_id", uid).order("created_at", { ascending: false }),
      sb.from("customer_notifications").select("*").eq("customer_id", uid).order("created_at", { ascending: false }).limit(50),
    ]);
    if (Array.isArray(addrRes.data)) setAddresses(addrRes.data as AddressRow[]);
    if (Array.isArray(revRes.data)) setReviews(revRes.data as ReviewRow[]);
    if (Array.isArray(notifRes.data)) setNotifications(notifRes.data as NotificationRow[]);
  };

  const loadChatMessages = async () => {
    const sb = getSupabaseClient();
    if (!sb) return;
    const { data: sessionData } = await sb.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;
    const res = await fetch("/api/support/messages", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(d.messages)) {
      setChatMessages(d.messages as SupportMessageRow[]);
    }
  };

  const hydrateSession = async () => {
    try {
      const sb = getSupabaseClient();
      if (!sb) return;
      const { data } = await sb.auth.getUser();
      const authUser = data.user;
      if (!authUser) {
        setUser(null);
        return;
      }
      const { data: prof } = await sb
        .from("customer_profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      const merged: CustomerProfile = {
        id: authUser.id,
        full_name: prof?.full_name || authUser.user_metadata?.full_name || "Customer",
        email: prof?.email || authUser.email || "",
        phone: prof?.phone || authUser.user_metadata?.phone || "",
        whatsapp_number: prof?.whatsapp_number || "",
        address: prof?.address || "",
        avatar_url: prof?.avatar_url || "",
        email_verified: Boolean(prof?.email_verified ?? authUser.email_confirmed_at),
        whatsapp_verified: Boolean(prof?.whatsapp_verified),
        account_status: prof?.account_status || "active",
        created_at: prof?.created_at || authUser.created_at,
      };
      merged.customer_code = buildCustomerId(merged);
      setUser(merged);
      setFullName(merged.full_name);
      setPhone(merged.phone);
      setWhatsappNumber(merged.whatsapp_number || "");
      setAddress(merged.address || "");
      setAvatarUrl(merged.avatar_url || "");
      void loadOrders(authUser.id);
      void loadSecondaryData(authUser.id);
      void loadChatMessages();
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
    void hydrateSession();
  }, []);

  useEffect(() => {
    if (!user?.id || activeTab !== "chat") return;
    const t = setInterval(() => {
      void loadChatMessages();
    }, 6000);
    return () => clearInterval(t);
  }, [user?.id, activeTab]);

  const handleAuthSuccess = (profile: AuthCustomerProfile) => {
    const merged: CustomerProfile = {
      id: profile.id,
      full_name: profile.full_name,
      email: profile.email,
      phone: profile.phone,
      whatsapp_number: profile.whatsapp_number || "",
      email_verified: profile.email_verified,
      whatsapp_verified: profile.whatsapp_verified,
      account_status: profile.account_status || "active",
    };
    merged.customer_code = buildCustomerId(merged);
    setUser(merged);
    setFullName(merged.full_name);
    setPhone(merged.phone);
    setCheckingSession(false);
    void loadOrders(profile.id);
    void loadSecondaryData(profile.id);
    void loadChatMessages();
  };

  const handleLogout = async () => {
    const sb = getSupabaseClient();
    if (sb) await sb.auth.signOut();
    setUser(null);
    setOrders([]);
    setChatMessages([]);
  };

  const handleAvatarUpload = async (files: FileList | null) => {
    if (!files?.[0]) return;
    setUploadingAvatar(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", files[0]);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.url) {
        setErr(d.error || "ছবি আপলোড ব্যর্থ হয়েছে।");
        return;
      }
      const stamp = Date.now();
      setMediaKey(stamp);
      setAvatarUrl(withCacheBust(d.url, stamp));
      setIsEditingProfile(true);
      setMsg("✅ প্রোফাইল ছবি আপলোড হয়েছে। Save Profile চাপুন।");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      const sb = getSupabaseClient();
      if (!sb) return;
      const cleanAvatar = avatarUrl && !avatarUrl.startsWith("data:") ? avatarUrl.trim() : null;
      const { error } = await sb
        .from("customer_profiles")
        .update({
          full_name: fullName.trim() || user.full_name,
          phone: phone.trim() || user.phone,
          whatsapp_number: (whatsappNumber || phone).trim() || null,
          address: address.trim() || null,
          avatar_url: cleanAvatar,
        })
        .eq("id", user.id);
      if (error) {
        setErr(error.message);
        return;
      }
      setUser({
        ...user,
        full_name: fullName.trim() || user.full_name,
        phone: phone.trim() || user.phone,
        whatsapp_number: whatsappNumber.trim(),
        address: address.trim(),
        avatar_url: cleanAvatar || "",
      });
      setIsEditingProfile(false);
      setMsg("✅ প্রোফাইল তথ্য সংরক্ষণ করা হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const sb = getSupabaseClient();
    if (!sb) return;
    const { data, error } = await sb
      .from("customer_addresses")
      .insert({ ...addrForm, customer_id: user.id })
      .select("*")
      .single();
    if (error) {
      setErr(error.message);
      return;
    }
    setAddresses((prev) => [data as AddressRow, ...prev]);
    setMsg("✅ নতুন ঠিকানা সংরক্ষণ করা হয়েছে।");
  };

  const handleDeleteAddress = async (id: string) => {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.from("customer_addresses").delete().eq("id", id);
    setAddresses((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const matchedOrder = orders.find((o) => o.order_number === reviewOrderId);
    if (!matchedOrder) {
      setErr("শুধুমাত্র কেনা অর্ডারের প্রোডাক্টে রিভিউ দেওয়া যাবে।");
      return;
    }
    const firstItem = matchedOrder.items?.[0];
    const sb = getSupabaseClient();
    if (!sb) return;

    if (editingReviewId) {
      const { error } = await sb
        .from("product_reviews")
        .update({ rating: reviewRating, comment: reviewComment, photos: reviewPhotos })
        .eq("id", editingReviewId);
      if (error) return setErr(error.message);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === editingReviewId
            ? { ...r, rating: reviewRating, comment: reviewComment, photos: reviewPhotos }
            : r
        )
      );
      setEditingReviewId(null);
      setMsg("✅ রিভিউ আপডেট হয়েছে।");
    } else {
      const { data, error } = await sb
        .from("product_reviews")
        .insert({
          customer_id: user.id,
          order_id: matchedOrder.order_number,
          product_id: firstItem?.productId || matchedOrder.id,
          product_name: firstItem?.name || `Order #${matchedOrder.order_number}`,
          product_image: firstItem?.image_url || "",
          rating: reviewRating,
          comment: reviewComment,
          photos: reviewPhotos,
          verified_buyer: true,
        })
        .select("*")
        .single();
      if (error) return setErr(error.message);
      setReviews((prev) => [data as ReviewRow, ...prev]);
      setMsg("✅ রিভিউ যোগ করা হয়েছে।");
    }
    setReviewComment("");
    setReviewPhotos([]);
  };

  const handleDeleteReview = async (id: string) => {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.from("product_reviews").delete().eq("id", id);
    setReviews((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !chatInput.trim()) return;
    setSendingChat(true);
    setErr("");
    try {
      const sb = getSupabaseClient();
      const session = (await sb?.auth.getSession())?.data.session;
      const code = buildCustomerId(user);
      const res = await fetch("/api/support/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token || ""}`,
        },
        body: JSON.stringify({ message: chatInput.trim(), customerCode: code }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(d.error || "মেসেজ পাঠানো যায়নি।");
        return;
      }
      setChatMessages((prev) => [...prev, d.message as SupportMessageRow]);
      setChatInput("");
    } finally {
      setSendingChat(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb || newPassword.length < 8) {
      setErr("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
      return;
    }
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) return setErr(error.message);
    setNewPassword("");
    setMsg("✅ পাসওয়ার্ড পরিবর্তন হয়েছে।");
  };

  const stats = useMemo(() => {
    let pending = 0, processing = 0, delivered = 0, cancelled = 0, returned = 0, spent = 0;
    for (const o of orders) {
      const k = classifyOrderStatus(o.hub_status || o.order_status);
      if (k === "delivered") delivered += 1;
      else if (k === "cancelled") cancelled += 1;
      else if (k === "returned") returned += 1;
      else if (String(o.order_status).toLowerCase().includes("pending")) pending += 1;
      else processing += 1;
      if (k !== "cancelled") spent += Number(o.total || 0);
    }
    const totalEarned = Math.floor(spent / 100);
    const availablePoints = Math.max(0, totalEarned - pointsRedeemed);
    const avgRating =
      reviews.length > 0
        ? (reviews.reduce((a, b) => a + b.rating, 0) / reviews.length).toFixed(1)
        : "4.8";
    return {
      totalOrders: orders.length,
      pending,
      processing,
      delivered,
      cancelled,
      returned,
      totalEarned,
      availablePoints,
      avgRating,
    };
  }, [orders, reviews, pointsRedeemed]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    return orders.filter((o) =>
      String(o.hub_status || o.order_status || "").toLowerCase().includes(orderFilter)
    );
  }, [orders, orderFilter]);

  const trackedOrder = useMemo(() => {
    const q = trackingQuery.trim().toLowerCase();
    if (!q) return selectedOrder || orders[0] || null;
    return (
      orders.find(
        (o) =>
          String(o.order_number || "").toLowerCase().includes(q) ||
          String(o.tracking_code || "").toLowerCase().includes(q)
      ) || null
    );
  }, [orders, trackingQuery, selectedOrder]);

  const customerCode = user ? buildCustomerId(user) : "IBRO-00000";
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const waHref = buildWhatsAppLink(
    user?.whatsapp_number || user?.phone || "8801700000000",
    `Hello IBRO Fashion House, ID: ${customerCode}`
  );

  return (
    <div className="min-h-screen bg-[#F5F3EC] text-[#0F3D2E]">
      {/* Top Strip */}
      <div className="bg-[#0F3D2E] px-4 py-2 text-[11px] text-[#F5F3EC]">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <span>Free Delivery Across Bangladesh  |  Secure Payment  |  Easy Return</span>
          <span>Welcome to IBRO</span>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#E3DDD0] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="text-xl font-extrabold tracking-tight text-[#0F3D2E]">
            IBRO <span className="block text-[10px] font-semibold text-[#C8A24A]">Fashion House</span>
          </Link>
          <div className="hidden flex-1 max-w-md md:block">
            <input
              placeholder="Search for products, ID or category..."
              className="w-full rounded-full border border-[#D8D1C2] bg-[#F8F6F1] px-4 py-2 text-xs outline-none"
            />
          </div>
          <nav className="flex items-center gap-4 text-xs font-semibold">
            <Link href="/">Home</Link>
            <Link href="/shop">Shop</Link>
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className="rounded-full border border-[#0F3D2E] px-3 py-1.5 text-[#0F3D2E]"
            >
              Chat ({customerCode})
            </button>
          </nav>
        </div>
      </header>

      {checkingSession ? (
        <div className="mx-auto my-16 max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
          Session যাচাই করা হচ্ছে...
        </div>
      ) : !user ? (
        <div className="mx-auto my-10 max-w-xl px-4">
          <AuthModalOrPage
            defaultMode="login"
            initialEmail={initialAuthEmail}
            resetNotice={showResetNotice}
            onSuccess={handleAuthSuccess}
          />
        </div>
      ) : (
        <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[270px_minmax(0,1fr)]">
          {/* Left Sidebar (Image Theme) */}
          <aside className="flex flex-col justify-between rounded-3xl bg-[#0F3D2E] p-5 text-white shadow-sm">
            <div>
              <div className="flex flex-col items-center border-b border-white/15 pb-5 text-center">
                <label className="relative cursor-pointer">
                  <img
                    src={
                      avatarUrl
                        ? withCacheBust(avatarUrl, mediaKey)
                        : `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || user.full_name)}&background=C8A24A&color=0F3D2E`
                    }
                    alt={fullName || user.full_name}
                    className="h-20 w-20 rounded-full border-2 border-[#C8A24A] object-cover"
                  />
                  <span className="absolute bottom-0 right-0 rounded-full bg-[#C8A24A] px-1.5 py-0.5 text-[10px] font-bold text-[#0F3D2E]">
                    📷
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleAvatarUpload(e.target.files)}
                  />
                </label>
                <div className="mt-3 text-base font-bold">{fullName || user.full_name}</div>
                <div className="text-[11px] text-white/75">{user.email}</div>
                <div className="mt-2 rounded-full bg-[#C8A24A] px-3 py-0.5 text-[11px] font-bold text-[#0F3D2E]">
                  ★ {user.account_status === "active" ? "Gold Member" : user.account_status} • {customerCode}
                </div>
              </div>

              <div className="mt-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActiveTab(item.key)}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                        active
                          ? "bg-[#F5F3EC] text-[#0F3D2E] font-bold"
                          : "text-white/90 hover:bg-white/10"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span>{item.icon}</span>
                        <span>{item.label}</span>
                      </span>
                      {item.key === "notifications" && unreadCount > 0 ? (
                        <span className="rounded-full bg-[#C8A24A] px-2 py-0.5 text-[10px] font-bold text-[#0F3D2E]">
                          {unreadCount}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-rose-200 hover:bg-white/10"
                >
                  <span>↪</span>
                  <span>Logout</span>
                </button>
              </div>
            </div>

            <div className="mt-6 border-t border-white/15 pt-4 text-center text-[11px] text-[#C8A24A]">
              IBRO Fashion House
              <div className="text-[10px] text-white/70">“Style that feels like you.”</div>
            </div>
          </aside>

          {/* Right Content */}
          <section className="space-y-5">
            {msg ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
                {msg}
              </div>
            ) : null}
            {err ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {err}
              </div>
            ) : null}

            {/* Top Welcome + Points Pill */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-[#0F3D2E]">
                  Hello, {fullName || user.full_name}! 👋
                </h1>
                <p className="text-xs text-[#5A6D65]">Welcome back to IBRO Fashion House</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("points")}
                className="rounded-full bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-[#F5F3EC]"
              >
                ★ Your Points: {stats.availablePoints} pts
              </button>
            </div>

            {/* 2. Dashboard Overview */}
            {activeTab === "dashboard" && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {[
                    { label: "Total Orders", val: stats.totalOrders, tab: "orders" as NavTab, icon: "🛒" },
                    { label: "Delivered", val: stats.delivered, tab: "orders" as NavTab, icon: "✅" },
                    { label: "Cancelled", val: stats.cancelled, tab: "orders" as NavTab, icon: "✕" },
                    { label: "Returns", val: stats.returned, tab: "orders" as NavTab, icon: "↩" },
                    { label: "Rating", val: `${stats.avgRating}/5`, tab: "reviews" as NavTab, icon: "⭐" },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => setActiveTab(s.tab)}
                      className="rounded-2xl border border-[#E5DEC9] bg-white p-4 text-center shadow-sm transition hover:border-[#0F3D2E]"
                    >
                      <div className="text-lg">{s.icon}</div>
                      <div className="mt-1 text-2xl font-extrabold text-[#0F3D2E]">{s.val}</div>
                      <div className="text-xs text-[#5A6D65]">{s.label}</div>
                    </button>
                  ))}
                </div>

                <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
                  <div className="rounded-3xl border border-[#E5DEC9] bg-white p-5">
                    <div className="mb-4 flex items-center justify-between">
                      <h2 className="text-base font-bold">🛍 My Orders</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab("orders")}
                        className="rounded-full bg-[#0F3D2E] px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        View All Orders →
                      </button>
                    </div>
                    <div className="space-y-3">
                      {orders.slice(0, 3).map((o) => {
                        const item = o.items?.[0];
                        return (
                          <div
                            key={o.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ECE6D8] bg-[#FAF9F5] p-3"
                          >
                            <div className="flex items-center gap-3">
                              <img
                                src={item?.image_url || "https://via.placeholder.com/64"}
                                alt={item?.name || o.order_number}
                                className="h-16 w-14 rounded-xl object-cover"
                              />
                              <div>
                                <div className="text-sm font-bold">{item?.name || `Order #${o.order_number}`}</div>
                                <div className="text-[11px] text-[#5A6D65]">
                                  Order ID: #{o.order_number} • {o.payment_status}
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className="text-xs font-bold">৳{Number(o.total || 0).toLocaleString("en-BD")}</span>
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                    {o.hub_status || o.order_status}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrder(o);
                                  setActiveTab("track");
                                }}
                                className="rounded-full bg-[#0F3D2E] px-3.5 py-1.5 text-[11px] font-bold text-white"
                              >
                                Track Order →
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(o)}
                                className="text-[11px] font-semibold text-[#0F3D2E] underline"
                              >
                                View Details
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-3xl border border-[#E5DEC9] bg-white p-5">
                    <h2 className="text-base font-bold">📍 Track Your Package</h2>
                    <div className="mt-3 flex gap-2">
                      <input
                        value={trackingQuery}
                        onChange={(e) => setTrackingQuery(e.target.value)}
                        placeholder="Enter Tracking ID (e.g. ST123456789)"
                        className="flex-1 rounded-full border border-[#D8D1C2] bg-[#FAF9F5] px-4 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setActiveTab("track")}
                        className="rounded-full bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white"
                      >
                        Track
                      </button>
                    </div>
                    <div className="mt-4 rounded-2xl bg-[#0F3D2E] px-4 py-2.5 text-xs font-bold text-white flex justify-between">
                      <span>✓ Tracking ID: {trackedOrder?.tracking_code || "N/A"}</span>
                      <span className="text-[#C8A24A]">{trackedOrder?.hub_status || trackedOrder?.order_status || "Pending"}</span>
                    </div>
                    <div className="mt-4 space-y-2.5 border-l-2 border-[#0F3D2E]/25 pl-4">
                      {["Order Confirmed", "Processing", "In Courier", "In Inquiry", "Out for Delivery", "Delivered"].map(
                        (st, idx) => {
                          const cur = trackedOrder ? getStageIndex(trackedOrder.hub_status || trackedOrder.order_status) : 0;
                          return (
                            <div key={st} className="text-xs">
                              <span className={idx <= cur ? "font-bold text-[#0F3D2E]" : "text-slate-400"}>
                                {idx <= cur ? "● " : "○ "}
                                {st}
                              </span>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* 1. My Profile */}
            {activeTab === "profile" && (
              <form onSubmit={handleSaveProfile} className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[#ECE6D8] pb-3">
                  <div>
                    <h2 className="text-lg font-bold">My Profile</h2>
                    <p className="text-xs text-[#5A6D65]">
                      Member since: {user.created_at ? new Date(user.created_at).toLocaleDateString("en-GB") : "N/A"} • Status: {user.account_status || "active"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile((v) => !v)}
                    className="rounded-full border border-[#0F3D2E] px-4 py-1.5 text-xs font-bold"
                  >
                    ✏️ {isEditingProfile ? "Cancel Edit" : "Edit Profile"}
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-semibold">
                    Full Name
                    <input disabled={!isEditingProfile} value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8D1C2] bg-[#FAF9F5] px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold">
                    Email Address
                    <input disabled value={user.email} className="mt-1 w-full rounded-xl border border-[#E5DEC9] bg-slate-100 px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold">
                    Mobile Number
                    <input disabled={!isEditingProfile} value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8D1C2] bg-[#FAF9F5] px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold">
                    WhatsApp Number
                    <input disabled={!isEditingProfile} value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8D1C2] bg-[#FAF9F5] px-3 py-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold sm:col-span-2">
                    Address
                    <textarea disabled={!isEditingProfile} rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 w-full rounded-xl border border-[#D8D1C2] bg-[#FAF9F5] px-3 py-2 text-sm" />
                  </label>
                </div>
                {isEditingProfile && (
                  <button type="submit" disabled={saving || uploadingAvatar} className="rounded-full bg-[#0F3D2E] px-6 py-2.5 text-xs font-bold text-white">
                    {saving ? "Saving..." : "Save Profile"}
                  </button>
                )}
              </form>
            )}

            {/* 3. My Orders */}
            {activeTab === "orders" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {["all", "pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setOrderFilter(f)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize ${
                        orderFilter === f ? "bg-[#0F3D2E] text-white" : "bg-[#F5F3EC] text-[#0F3D2E]"
                      }`}
                    >
                      {f === "all" ? "All Orders" : f}
                    </button>
                  ))}
                </div>
                <div className="space-y-3">
                  {filteredOrders.map((o) => {
                    const item = o.items?.[0];
                    return (
                      <div key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5DEC9] bg-[#FAF9F5] p-4">
                        <div className="flex items-center gap-3">
                          <img src={item?.image_url || "https://via.placeholder.com/64"} alt={item?.name || ""} className="h-16 w-16 rounded-xl object-cover" />
                          <div className="text-xs space-y-0.5">
                            <div className="text-sm font-bold">{item?.name || `Order #${o.order_number}`}</div>
                            <div>Order ID: #{o.order_number} • Date: {new Date(o.created_at).toLocaleDateString("en-GB")}</div>
                            <div>Qty: {item?.quantity || 1} • Size: {item?.size || "-"} • Color: {item?.color || "-"}</div>
                            <div>Total: ৳{Number(o.total || 0).toLocaleString("en-BD")} • Delivery: ৳{Number(o.delivery_charge || 0)} • Payment: {o.payment_status}</div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setSelectedOrder(o)} className="rounded-full border border-[#0F3D2E] px-3 py-1.5 text-xs font-bold">
                            View Details
                          </button>
                          <button type="button" onClick={() => { setSelectedOrder(o); setActiveTab("track"); }} className="rounded-full bg-[#0F3D2E] px-3.5 py-1.5 text-xs font-bold text-white">
                            Track Order
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Track Package */}
            {activeTab === "track" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-4">
                <h2 className="text-lg font-bold">Track Package</h2>
                <input
                  value={trackingQuery}
                  onChange={(e) => setTrackingQuery(e.target.value)}
                  placeholder="Enter Tracking ID or Order Number"
                  className="w-full rounded-xl border border-[#D8D1C2] bg-[#FAF9F5] px-4 py-2.5 text-sm"
                />
                {trackedOrder ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl bg-[#FAF9F5] p-4 text-xs space-y-1.5">
                      <div><strong>Tracking ID:</strong> {trackedOrder.tracking_code || "Pending"}</div>
                      <div><strong>Courier:</strong> {trackedOrder.courier_name || "Steadfast / Pathao"}</div>
                      <div><strong>Booked:</strong> {new Date(trackedOrder.created_at).toLocaleString("en-GB")}</div>
                      <div><strong>Last Update:</strong> {new Date(trackedOrder.updated_at || trackedOrder.created_at).toLocaleString("en-GB")}</div>
                      <div><strong>Current Status:</strong> {trackedOrder.hub_status || trackedOrder.order_status}</div>
                      <div><strong>Delivery Address:</strong> {trackedOrder.delivery_address || address || "N/A"}</div>
                      <button type="button" onClick={() => setActiveTab("chat")} className="mt-2 rounded-full bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white">
                        Contact Support
                      </button>
                    </div>
                    <div className="space-y-2">
                      {["Order Confirmed", "Processing", "In Courier", "In Inquiry", "Out for Delivery", "Delivered"].map((st, i) => {
                        const activeIdx = getStageIndex(trackedOrder.hub_status || trackedOrder.order_status);
                        return (
                          <div key={st} className={`rounded-xl border px-3 py-2 text-xs font-bold ${i <= activeIdx ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-[#E5DEC9] bg-white text-slate-400"}`}>
                            {i + 1}. {st}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {/* 5. My Reviews */}
            {activeTab === "reviews" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold">My Reviews &amp; Rating ({stats.avgRating}/5 • {reviews.length} reviews)</h2>
                </div>
                <form onSubmit={handleSubmitReview} className="grid gap-3 rounded-2xl bg-[#FAF9F5] p-4 sm:grid-cols-2">
                  <select value={reviewOrderId} onChange={(e) => setReviewOrderId(e.target.value)} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs">
                    <option value="">কেনা অর্ডার নির্বাচন করুন (Verified Buyer)</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.order_number}>Order #{o.order_number}</option>
                    ))}
                  </select>
                  <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs">
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Star Rating</option>
                    ))}
                  </select>
                  <textarea value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="আপনার লিখিত মন্তব্য..." className="sm:col-span-2 rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" rows={2} />
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      const urls: string[] = [];
                      for (const f of files) {
                        const fd = new FormData();
                        fd.append("file", f);
                        const r = await fetch("/api/upload", { method: "POST", body: fd });
                        const d = await r.json().catch(() => ({}));
                        if (d.url) urls.push(d.url);
                      }
                      setReviewPhotos(urls);
                    }}
                    className="text-xs"
                  />
                  <button type="submit" className="rounded-full bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white">
                    {editingReviewId ? "Update Review" : "Submit Review"}
                  </button>
                </form>
                <div className="space-y-3">
                  {reviews.map((rv) => (
                    <div key={rv.id} className="rounded-2xl border border-[#E5DEC9] p-4 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{rv.product_name} • {"★".repeat(rv.rating)}</span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">Verified Buyer</span>
                      </div>
                      <p>{rv.comment}</p>
                      <div className="flex gap-2 pt-1">
                        <button type="button" onClick={() => { setEditingReviewId(rv.id); setReviewRating(rv.rating); setReviewComment(rv.comment); }} className="underline font-bold">Edit</button>
                        <button type="button" onClick={() => void handleDeleteReview(rv.id)} className="underline text-rose-700 font-bold">Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. Wishlist */}
            {activeTab === "wishlist" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6">
                <h2 className="text-lg font-bold">Wishlist ({wishlistIds.length} Saved Products)</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {wishlistIds.map((id) => (
                    <div key={id} className="rounded-2xl border border-[#E5DEC9] p-4 text-xs flex items-center justify-between">
                      <span className="font-bold">Product #{id}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = wishlistIds.filter((x) => x !== id);
                          setWishlistIds(next);
                          localStorage.setItem("ibro_wishlist", JSON.stringify(next));
                        }}
                        className="rounded-full bg-rose-50 px-3 py-1 font-bold text-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. Address Book */}
            {activeTab === "addresses" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-5">
                <h2 className="text-lg font-bold">Address Book</h2>
                <form onSubmit={handleAddAddress} className="grid gap-3 rounded-2xl bg-[#FAF9F5] p-4 sm:grid-cols-3">
                  <input required placeholder="Full Name" value={addrForm.full_name} onChange={(e) => setAddrForm({ ...addrForm, full_name: e.target.value })} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <input required placeholder="Mobile Number" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <input placeholder="Alternative Number" value={addrForm.alt_phone} onChange={(e) => setAddrForm({ ...addrForm, alt_phone: e.target.value })} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <input required placeholder="Division" value={addrForm.division} onChange={(e) => setAddrForm({ ...addrForm, division: e.target.value })} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <input required placeholder="District" value={addrForm.district} onChange={(e) => setAddrForm({ ...addrForm, district: e.target.value })} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <input required placeholder="Upazila / Thana" value={addrForm.upazila} onChange={(e) => setAddrForm({ ...addrForm, upazila: e.target.value })} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <input required placeholder="Full Delivery Address" value={addrForm.full_address} onChange={(e) => setAddrForm({ ...addrForm, full_address: e.target.value })} className="sm:col-span-2 rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <input placeholder="Postal Code" value={addrForm.postal_code} onChange={(e) => setAddrForm({ ...addrForm, postal_code: e.target.value })} className="rounded-xl border border-[#D8D1C2] bg-white px-3 py-2 text-xs" />
                  <button type="submit" className="sm:col-span-3 rounded-full bg-[#0F3D2E] py-2 text-xs font-bold text-white">
                    + Add Address
                  </button>
                </form>
                <div className="grid gap-3 sm:grid-cols-2">
                  {addresses.map((a) => (
                    <div key={a.id} className="rounded-2xl border border-[#E5DEC9] p-4 text-xs space-y-1">
                      <div className="font-bold">{a.full_name} ({a.phone})</div>
                      <div>{a.full_address}, {a.upazila}, {a.district}, {a.division} {a.postal_code || ""}</div>
                      <button type="button" onClick={() => void handleDeleteAddress(a.id)} className="text-rose-700 font-bold underline">Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 8. My Points */}
            {activeTab === "points" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-4">
                <h2 className="text-lg font-bold">My Points &amp; Rewards</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-[#FAF9F5] p-4">Total Earned: <strong>{stats.totalEarned}</strong></div>
                  <div className="rounded-2xl bg-[#FAF9F5] p-4">Available: <strong>{stats.availablePoints}</strong></div>
                  <div className="rounded-2xl bg-[#FAF9F5] p-4">Used: <strong>{pointsRedeemed}</strong></div>
                </div>
                <button
                  type="button"
                  disabled={stats.availablePoints < 100}
                  onClick={() => {
                    setPointsRedeemed((p) => p + 100);
                    setMsg("✅ 100 Points Redeem করে Discount Coupon যুক্ত করা হয়েছে।");
                  }}
                  className="rounded-full bg-[#0F3D2E] px-5 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Redeem 100 Points
                </button>
              </div>
            )}

            {/* 9. Notifications */}
            {activeTab === "notifications" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-3">
                <h2 className="text-lg font-bold">Notifications</h2>
                {notifications.length === 0 ? (
                  <p className="text-xs text-[#5A6D65]">কোনো নোটিফিকেশন নেই।</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className={`rounded-2xl border p-3.5 text-xs ${n.is_read ? "bg-white border-[#E5DEC9]" : "bg-[#FAF9F5] border-[#0F3D2E]"}`}>
                      <div className="font-bold">{n.title} <span className="text-[10px] text-[#C8A24A]">({n.is_read ? "Read" : "Unread"})</span></div>
                      <div className="mt-1">{n.body}</div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 10. Settings */}
            {activeTab === "settings" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-5">
                <h2 className="text-lg font-bold">Settings</h2>
                <form onSubmit={handlePasswordChange} className="flex flex-wrap gap-2">
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New Password (min 8 chars)" className="rounded-xl border border-[#D8D1C2] bg-[#FAF9F5] px-3 py-2 text-xs" />
                  <button type="submit" className="rounded-full bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white">Change Password</button>
                </form>
                <div className="flex flex-wrap gap-4 text-xs font-semibold">
                  <label className="flex items-center gap-2"><input type="checkbox" checked={emailPrefs} onChange={(e) => setEmailPrefs(e.target.checked)} /> Email Preferences</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={notifPrefs} onChange={(e) => setNotifPrefs(e.target.checked)} /> Notification Preferences</label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Delete Account Request reason..." className="rounded-xl border border-[#D8D1C2] px-3 py-2 text-xs" />
                  <button type="button" onClick={() => setMsg("📩 Delete Account Request সাবমিট হয়েছে।")} className="rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700">
                    Request Delete Account
                  </button>
                </div>
              </div>
            )}

            {/* 11. Customer Support */}
            {activeTab === "support" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-6 space-y-3 text-xs">
                <h2 className="text-lg font-bold">Customer Support</h2>
                <div className="flex flex-wrap gap-2">
                  <a href={waHref} target="_blank" rel="noreferrer" className="rounded-full bg-[#0F3D2E] px-4 py-2 font-bold text-white">WhatsApp Support</a>
                  <button type="button" onClick={() => setActiveTab("chat")} className="rounded-full border border-[#0F3D2E] px-4 py-2 font-bold">Live Support Chat</button>
                </div>
                <p>Email: support@ibrofashion.com • Hotline: +880 1700-000000</p>
                <p>Return &amp; Refund Policy: ডেলিভারির ৩ দিনের মধ্যে ত্রুটিপূর্ণ পার্সেলের ক্ষেত্রে রিটার্ন/এক্সচেঞ্জ প্রযোজ্য।</p>
              </div>
            )}

            {/* 12+1. Telegram-Synced Support Chat (Strict ID Isolation) */}
            {activeTab === "chat" && (
              <div className="rounded-3xl border border-[#E5DEC9] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#ECE6D8] pb-3">
                  <div>
                    <h2 className="text-lg font-bold">💬 Support Chat (Messenger Style)</h2>
                    <p className="text-xs text-[#5A6D65]">
                      আপনার আইডি: <strong>{customerCode}</strong> — Telegram গ্রুপে আপনার আইডিতে রিপ্লাই দিলে শুধু এই প্রোফাইলেই দেখা যাবে।
                    </p>
                  </div>
                  <button type="button" onClick={() => void loadChatMessages()} className="rounded-full border border-[#0F3D2E] px-3 py-1 text-xs font-bold">
                    🔄 Refresh
                  </button>
                </div>

                <div className="h-80 overflow-y-auto space-y-2.5 rounded-2xl bg-[#FAF9F5] p-4">
                  {chatMessages.length === 0 ? (
                    <div className="py-16 text-center text-xs text-[#5A6D65]">
                      আপনার প্রশ্ন লিখুন—সরাসরি Telegram সাপোর্ট গ্রুপে পৌঁছে যাবে।
                    </div>
                  ) : (
                    chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs ${
                          m.sender === "customer"
                            ? "ml-auto bg-[#0F3D2E] text-white"
                            : "bg-white border border-[#E5DEC9] text-[#0F3D2E]"
                        }`}
                      >
                        <div className="text-[10px] opacity-75 mb-0.5">
                          {m.sender === "customer" ? `You (${m.customer_code})` : "IBRO Support"}
                        </div>
                        <div>{m.message}</div>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendChat} className="flex gap-2">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="মেসেজ লিখুন..."
                    className="flex-1 rounded-full border border-[#D8D1C2] bg-[#FAF9F5] px-4 py-2.5 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat}
                    className="rounded-full bg-[#0F3D2E] px-5 py-2.5 text-xs font-bold text-white disabled:opacity-60"
                  >
                    {sendingChat ? "Sending..." : "Send"}
                  </button>
                </form>
              </div>
            )}

            {/* Order Details Modal */}
            {selectedOrder && (
              <div
                onClick={() => setSelectedOrder(null)}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-3xl bg-white p-6 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold">Order #{selectedOrder.order_number}</h3>
                    <button type="button" onClick={() => setSelectedOrder(null)} className="rounded-full border px-3 py-1 font-bold">Close</button>
                  </div>
                  <div>Status: <strong>{selectedOrder.hub_status || selectedOrder.order_status}</strong></div>
                  <div>Payment: <strong>{selectedOrder.payment_method || "COD"}</strong> ({selectedOrder.payment_status})</div>
                  <div>Total: <strong>৳{Number(selectedOrder.total || 0).toLocaleString("en-BD")}</strong></div>
                  <div>Address: <strong>{selectedOrder.delivery_address || "N/A"}</strong></div>
                </div>
              </div>
            )}
          </section>
        </main>
      )}

      {/* Footer */}
      <footer className="mt-12 bg-[#0F3D2E] px-4 py-8 text-xs text-white/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-base font-bold text-white">IBRO Fashion House</div>
            <div className="text-[11px] text-white/70">“Style that feels like you.”</div>
          </div>
          <div>© 2026 IBRO Fashion House. All Rights Reserved.</div>
        </div>
      </footer>
    </div>
  );
}
