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
  hub_status?: string;
  total: number;
  delivery_charge?: number;
  payment_method?: string;
  payment_status: string;
  order_status: string;
  delivery_address?: string;
  created_at: string;
  updated_at?: string;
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
  | "dashboard"
  | "profile"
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
const FOREST_DARK = "#09281E";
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
      sb
        .from("customer_addresses")
        .select("*")
        .eq("customer_id", uid)
        .order("is_default", { ascending: false }),
      sb
        .from("product_reviews")
        .select("*")
        .eq("customer_id", uid)
        .order("created_at", { ascending: false }),
      sb
        .from("customer_notifications")
        .select("*")
        .eq("customer_id", uid)
        .order("created_at", { ascending: false })
        .limit(50),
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
      const cleanAvatar =
        avatarUrl && !avatarUrl.startsWith("data:") ? avatarUrl.trim() : null;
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
    if (error) return setErr(error.message);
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
    let pending = 0,
      processing = 0,
      delivered = 0,
      cancelled = 0,
      returned = 0,
      spent = 0;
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
    <div className="ibro-acc-root">
      <style>{`
        .ibro-acc-root { min-height: 100vh; background: ${CREAM}; color: ${FOREST}; font-family: 'Hind Siliguri', 'DM Sans', sans-serif; }
        .ibro-topstrip { background: ${FOREST_DARK}; color: #F5F3EC; font-size: 11px; padding: 7px 16px; }
        .ibro-topstrip-inner { max-width: 1320px; margin: 0 auto; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        .ibro-header { background: #FFFFFF; border-bottom: 1px solid #E3DDD0; position: sticky; top: 0; z-index: 30; }
        .ibro-header-inner { max-width: 1320px; margin: 0 auto; padding: 12px 16px; display: flex; align-items: center; justify-content: space-between; gap: 14px; }
        .ibro-brand { text-decoration: none; color: ${FOREST}; font-weight: 800; font-size: 20px; line-height: 1.05; display: block; }
        .ibro-brand span { display: block; font-size: 10px; color: ${GOLD}; font-weight: 700; }
        .ibro-search { flex: 1; max-width: 440px; border: 1px solid #D9D2C5; background: #FAF9F5; border-radius: 9999px; padding: 9px 16px; font-size: 12px; color: ${FOREST}; }
        .ibro-navlinks { display: flex; align-items: center; gap: 14px; font-size: 12px; font-weight: 700; }
        .ibro-navlinks a { color: ${FOREST}; text-decoration: none; }
        .ibro-chat-pill { background: #FFFFFF; color: ${FOREST}; border: 1.5px solid ${FOREST}; border-radius: 9999px; padding: 6px 12px; font-size: 11px; font-weight: 700; cursor: pointer; }
        .ibro-wrap { max-width: 1320px; margin: 0 auto; padding: 22px 16px 48px; display: grid; grid-template-columns: 270px minmax(0, 1fr); gap: 22px; align-items: start; }
        .ibro-side { background: ${FOREST}; color: #FFFFFF; border-radius: 24px; padding: 20px 14px; position: sticky; top: 82px; }
        .ibro-side-top { text-align: center; border-bottom: 1px solid rgba(255,255,255,0.14); padding-bottom: 16px; margin-bottom: 12px; }
        .ibro-avatar-wrap { position: relative; display: inline-block; cursor: pointer; }
        .ibro-avatar-img { width: 84px; height: 84px; border-radius: 9999px; object-fit: cover; border: 2.5px solid ${GOLD}; background: ${GOLD}; color: ${FOREST}; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 26px; }
        .ibro-cam { position: absolute; right: 0; bottom: 0; background: ${GOLD}; color: ${FOREST}; border-radius: 9999px; padding: 3px 6px; font-size: 10px; font-weight: 800; }
        .ibro-side-name { color: #FFFFFF; font-weight: 700; font-size: 16px; margin-top: 10px; }
        .ibro-side-email { color: rgba(255,255,255,0.78); font-size: 11px; word-break: break-all; }
        .ibro-badge { display: inline-block; margin-top: 8px; background: ${GOLD}; color: ${FOREST}; font-size: 10px; font-weight: 800; padding: 3px 10px; border-radius: 9999px; }
        .ibro-menu-btn { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-radius: 12px; border: 0; background: transparent; color: #FFFFFF; font-size: 12.5px; font-weight: 600; text-align: left; cursor: pointer; margin-bottom: 3px; }
        .ibro-menu-btn:hover { background: rgba(255,255,255,0.1); }
        .ibro-menu-active { background: ${CREAM}; color: ${FOREST}; font-weight: 800; }
        .ibro-side-foot { text-align: center; border-top: 1px solid rgba(255,255,255,0.14); margin-top: 14px; padding-top: 12px; color: ${GOLD}; font-size: 11px; }
        .ibro-main { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
        .ibro-welcome-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
        .ibro-pts-pill { background: ${FOREST}; color: #FFFFFF; border: 0; border-radius: 9999px; padding: 9px 16px; font-size: 12px; font-weight: 700; cursor: pointer; }
        .ibro-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
        .ibro-stat-card { background: #FFFFFF; border: 1px solid #E5DEC9; border-radius: 18px; padding: 14px 10px; text-align: center; cursor: pointer; color: ${FOREST}; }
        .ibro-stat-val { font-size: 24px; font-weight: 800; margin-top: 4px; }
        .ibro-stat-lbl { font-size: 11.5px; color: #5B6E66; }
        .ibro-dash-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 18px; }
        .ibro-card { background: #FFFFFF; border: 1px solid #E5DEC9; border-radius: 22px; padding: 20px; }
        .ibro-order-item { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; background: #FAF9F5; border: 1px solid #ECE6D8; border-radius: 16px; padding: 12px; }
        .ibro-btn-green { background: ${FOREST}; color: #FFFFFF; border: 0; border-radius: 9999px; padding: 7px 14px; font-size: 11.5px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; }
        .ibro-btn-outline { background: #FFFFFF; color: ${FOREST}; border: 1px solid ${FOREST}; border-radius: 9999px; padding: 7px 14px; font-size: 11.5px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; }
        .ibro-input { width: 100%; box-sizing: border-box; border: 1px solid #D8D1C2; background: #FAF9F5; border-radius: 12px; padding: 9px 12px; font-size: 12.5px; color: ${FOREST}; }
        .ibro-footer { background: ${FOREST}; color: #FFFFFF; padding: 26px 16px; margin-top: 32px; font-size: 12px; }
        .ibro-footer-inner { max-width: 1320px; margin: 0 auto; display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
        @media (max-width: 1080px) { .ibro-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ibro-dash-grid { grid-template-columns: 1fr; } }
        @media (max-width: 900px) { .ibro-wrap { grid-template-columns: 1fr; } .ibro-side { position: static; } .ibro-search { display: none; } }
      `}</style>

      <div className="ibro-topstrip">
        <div className="ibro-topstrip-inner">
          <span>Free Delivery Across Bangladesh  |  Secure Payment  |  Easy Return</span>
          <span>Welcome to IBRO</span>
        </div>
      </div>

      <header className="ibro-header">
        <div className="ibro-header-inner">
          <Link href="/" className="ibro-brand">
            IBRO <span>Fashion House</span>
          </Link>
          <input
            className="ibro-search"
            placeholder="Search for products, ID or category..."
          />
          <nav className="ibro-navlinks">
            <Link href="/">Home</Link>
            <Link href="/shop">Shop</Link>
            <button
              type="button"
              className="ibro-chat-pill"
              onClick={() => setActiveTab("chat")}
            >
              Chat ({customerCode})
            </button>
          </nav>
        </div>
      </header>

      {checkingSession ? (
        <div style={{ maxWidth: 440, margin: "60px auto" }} className="ibro-card">
          Session যাচাই করা হচ্ছে...
        </div>
      ) : !user ? (
        <div style={{ maxWidth: 560, margin: "36px auto", padding: "0 16px" }}>
          <AuthModalOrPage
            defaultMode="login"
            initialEmail={initialAuthEmail}
            resetNotice={showResetNotice}
            onSuccess={handleAuthSuccess}
          />
        </div>
      ) : (
        <div className="ibro-wrap">
          <aside className="ibro-side">
            <div className="ibro-side-top">
              <label className="ibro-avatar-wrap">
                {avatarUrl ? (
                  <img
                    src={withCacheBust(avatarUrl, mediaKey)}
                    alt={fullName || user.full_name}
                    className="ibro-avatar-img"
                  />
                ) : (
                  <div className="ibro-avatar-img">
                    {(fullName || user.full_name || "IB")
                      .split(" ")
                      .map((p) => p[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}
                <span className="ibro-cam">📷</span>
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => void handleAvatarUpload(e.target.files)}
                />
              </label>
              <div className="ibro-side-name">{fullName || user.full_name}</div>
              <div className="ibro-side-email">{user.email}</div>
              <div className="ibro-badge">
                ★ {user.account_status === "active" ? "Gold Member" : user.account_status} • {customerCode}
              </div>
            </div>

            <div>
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`ibro-menu-btn ${activeTab === item.key ? "ibro-menu-active" : ""}`}
                >
                  <span>
                    {item.icon} &nbsp;{item.label}
                  </span>
                  {item.key === "notifications" && unreadCount > 0 ? (
                    <span
                      style={{
                        background: GOLD,
                        color: FOREST,
                        borderRadius: 9999,
                        padding: "1px 7px",
                        fontSize: 10,
                        fontWeight: 800,
                      }}
                    >
                      {unreadCount}
                    </span>
                  ) : null}
                </button>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="ibro-menu-btn"
                style={{ color: "#FCA5A5", marginTop: 6 }}
              >
                <span>↪ &nbsp;Logout</span>
              </button>
            </div>

            <div className="ibro-side-foot">
              <div style={{ fontWeight: 800, fontSize: 14 }}>IBRO Fashion House</div>
              <div style={{ color: "rgba(255,255,255,0.75)", fontSize: 10 }}>
                “Style that feels like you.”
              </div>
            </div>
          </aside>

          <main className="ibro-main">
            {msg ? (
              <div
                style={{
                  background: "#ECFDF5",
                  border: "1px solid #A7F3D0",
                  color: "#065F46",
                  padding: "10px 14px",
                  borderRadius: 14,
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                {msg}
              </div>
            ) : null}
            {err ? (
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  color: "#B91C1C",
                  padding: "10px 14px",
                  borderRadius: 14,
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                {err}
              </div>
            ) : null}

            <div className="ibro-welcome-row">
              <div>
                <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>
                  Hello, {fullName || user.full_name}! 👋
                </h1>
                <div style={{ fontSize: 12, color: "#5B6E66" }}>
                  Welcome back to IBRO Fashion House
                </div>
              </div>
              <button
                type="button"
                className="ibro-pts-pill"
                onClick={() => setActiveTab("points")}
              >
                ★ Your Points: {stats.availablePoints} pts
              </button>
            </div>

            {activeTab === "dashboard" && (
              <>
                <div className="ibro-stats">
                  {[
                    { label: "Total Orders", val: stats.totalOrders, icon: "🛒", tab: "orders" as NavTab },
                    { label: "Delivered", val: stats.delivered, icon: "✅", tab: "orders" as NavTab },
                    { label: "Cancelled", val: stats.cancelled, icon: "✕", tab: "orders" as NavTab },
                    { label: "Returns", val: stats.returned, icon: "↩", tab: "orders" as NavTab },
                    { label: "Rating", val: `${stats.avgRating}/5`, icon: "⭐", tab: "reviews" as NavTab },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      className="ibro-stat-card"
                      onClick={() => setActiveTab(s.tab)}
                    >
                      <div style={{ fontSize: 18 }}>{s.icon}</div>
                      <div className="ibro-stat-val">{s.val}</div>
                      <div className="ibro-stat-lbl">{s.label}</div>
                    </button>
                  ))}
                </div>

                <div className="ibro-dash-grid">
                  <div className="ibro-card">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 14,
                      }}
                    >
                      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>🛍 My Orders</h2>
                      <button
                        type="button"
                        className="ibro-btn-green"
                        onClick={() => setActiveTab("orders")}
                      >
                        View All Orders →
                      </button>
                    </div>
                    {orders.length === 0 ? (
                      <div style={{ padding: 28, textAlign: "center", fontSize: 12.5, color: "#5B6E66" }}>
                        আপনার কোনো অর্ডার পাওয়া যায়নি।
                      </div>
                    ) : (
                      <div style={{ display: "grid", gap: 10 }}>
                        {orders.slice(0, 3).map((o) => {
                          const item = o.items?.[0];
                          return (
                            <div key={o.id} className="ibro-order-item">
                              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                <img
                                  src={item?.image_url || "https://via.placeholder.com/64"}
                                  alt={item?.name || o.order_number}
                                  style={{ width: 54, height: 64, borderRadius: 10, objectFit: "cover" }}
                                />
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                                    {item?.name || `Order #${o.order_number}`}
                                  </div>
                                  <div style={{ fontSize: 11, color: "#5B6E66" }}>
                                    Order ID: #{o.order_number} • {o.payment_status}
                                  </div>
                                  <div style={{ marginTop: 4, display: "flex", gap: 8, alignItems: "center" }}>
                                    <strong style={{ fontSize: 12.5 }}>
                                      ৳{Number(o.total || 0).toLocaleString("en-BD")}
                                    </strong>
                                    <span
                                      style={{
                                        background: "#DCFCE7",
                                        color: "#15803D",
                                        fontSize: 10,
                                        fontWeight: 700,
                                        padding: "2px 8px",
                                        borderRadius: 9999,
                                      }}
                                    >
                                      {o.hub_status || o.order_status}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                                <button
                                  type="button"
                                  className="ibro-btn-green"
                                  onClick={() => {
                                    setSelectedOrder(o);
                                    setActiveTab("track");
                                  }}
                                >
                                  Track Order →
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrder(o)}
                                  style={{ background: "none", border: 0, color: FOREST, fontSize: 11, fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}
                                >
                                  View Details
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="ibro-card">
                    <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 800 }}>
                      📍 Track Your Package
                    </h2>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        className="ibro-input"
                        value={trackingQuery}
                        onChange={(e) => setTrackingQuery(e.target.value)}
                        placeholder="Enter Tracking ID (e.g. ST123456789)"
                      />
                      <button
                        type="button"
                        className="ibro-btn-green"
                        onClick={() => setActiveTab("track")}
                      >
                        Track
                      </button>
                    </div>
                    <div
                      style={{
                        marginTop: 12,
                        background: FOREST,
                        color: "#FFFFFF",
                        borderRadius: 14,
                        padding: "10px 14px",
                        fontSize: 11.5,
                        fontWeight: 700,
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>✓ Tracking ID: {trackedOrder?.tracking_code || "N/A"}</span>
                      <span style={{ color: GOLD }}>
                        {trackedOrder?.hub_status || trackedOrder?.order_status || "Pending"}
                      </span>
                    </div>
                    <div style={{ marginTop: 14, borderLeft: `2px solid ${FOREST}`, paddingLeft: 14, display: "grid", gap: 10 }}>
                      {[
                        "Order Confirmed",
                        "Processing",
                        "In Courier",
                        "In Inquiry",
                        "Out for Delivery",
                        "Delivered",
                      ].map((st, idx) => {
                        const cur = trackedOrder
                          ? getStageIndex(trackedOrder.hub_status || trackedOrder.order_status)
                          : 0;
                        return (
                          <div key={st} style={{ fontSize: 12, fontWeight: idx <= cur ? 700 : 500, color: idx <= cur ? FOREST : "#94A3B8" }}>
                            {idx <= cur ? "● " : "○ "}
                            {st}
                          </div>
                        );
                      })}
                    </div>
                    <div
                      style={{
                        marginTop: 16,
                        paddingTop: 12,
                        borderTop: "1px solid #ECE6D8",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 11.5 }}>
                        <strong>Need Help?</strong>
                        <div style={{ color: "#5B6E66" }}>Contact our support team anytime.</div>
                      </div>
                      <button
                        type="button"
                        className="ibro-btn-green"
                        onClick={() => setActiveTab("chat")}
                      >
                        Contact Us →
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === "profile" && (
              <form onSubmit={handleSaveProfile} className="ibro-card" style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>My Profile</h2>
                  <button
                    type="button"
                    className="ibro-btn-outline"
                    onClick={() => setIsEditingProfile((v) => !v)}
                  >
                    ✏️ {isEditingProfile ? "Cancel Edit" : "Edit Profile"}
                  </button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                  <input disabled={!isEditingProfile} className="ibro-input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" />
                  <input disabled className="ibro-input" value={user.email} />
                  <input disabled={!isEditingProfile} className="ibro-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile Number" />
                  <input disabled={!isEditingProfile} className="ibro-input" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="WhatsApp Number" />
                </div>
                <textarea disabled={!isEditingProfile} rows={2} className="ibro-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" />
                {isEditingProfile && (
                  <button type="submit" disabled={saving || uploadingAvatar} className="ibro-btn-green" style={{ width: "fit-content" }}>
                    {saving ? "Saving..." : "Save Profile"}
                  </button>
                )}
              </form>
            )}

            {activeTab === "orders" && (
              <div className="ibro-card" style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {["all", "pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setOrderFilter(f)}
                      className={orderFilter === f ? "ibro-btn-green" : "ibro-btn-outline"}
                    >
                      {f === "all" ? "All Orders" : f}
                    </button>
                  ))}
                </div>
                {filteredOrders.map((o) => {
                  const item = o.items?.[0];
                  return (
                    <div key={o.id} className="ibro-order-item">
                      <div>
                        <div style={{ fontWeight: 800 }}>
                          {item?.name || `Order #${o.order_number}`} (#{o.order_number})
                        </div>
                        <div style={{ fontSize: 11.5, color: "#5B6E66" }}>
                          Qty: {item?.quantity || 1} • Size: {item?.size || "-"} • Color: {item?.color || "-"} • Total: ৳{Number(o.total || 0).toLocaleString("en-BD")}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="button" className="ibro-btn-outline" onClick={() => setSelectedOrder(o)}>
                          View Details
                        </button>
                        <button type="button" className="ibro-btn-green" onClick={() => { setSelectedOrder(o); setActiveTab("track"); }}>
                          Track Order
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "track" && (
              <div className="ibro-card" style={{ display: "grid", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Track Package</h2>
                <input className="ibro-input" value={trackingQuery} onChange={(e) => setTrackingQuery(e.target.value)} placeholder="Enter Tracking ID or Order Number" />
                {trackedOrder && (
                  <div style={{ fontSize: 12.5, lineHeight: 1.7 }}>
                    <div><strong>Tracking ID:</strong> {trackedOrder.tracking_code || "Pending"}</div>
                    <div><strong>Courier:</strong> {trackedOrder.courier_name || "Steadfast / Pathao"}</div>
                    <div><strong>Status:</strong> {trackedOrder.hub_status || trackedOrder.order_status}</div>
                    <div><strong>Address:</strong> {trackedOrder.delivery_address || address || "N/A"}</div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "reviews" && (
              <div className="ibro-card" style={{ display: "grid", gap: 14 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  My Reviews &amp; Rating ({stats.avgRating}/5)
                </h2>
                <form onSubmit={handleSubmitReview} style={{ display: "grid", gap: 10 }}>
                  <select className="ibro-input" value={reviewOrderId} onChange={(e) => setReviewOrderId(e.target.value)}>
                    <option value="">কেনা অর্ডার নির্বাচন করুন</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.order_number}>Order #{o.order_number}</option>
                    ))}
                  </select>
                  <select className="ibro-input" value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))}>
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Star</option>
                    ))}
                  </select>
                  <textarea rows={2} className="ibro-input" value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="আপনার মন্তব্য..." />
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
                  />
                  <button type="submit" className="ibro-btn-green" style={{ width: "fit-content" }}>
                    {editingReviewId ? "Update Review" : "Submit Review"}
                  </button>
                </form>
                {reviews.map((rv) => (
                  <div key={rv.id} className="ibro-order-item">
                    <div>
                      <strong>{rv.product_name}</strong> • {"★".repeat(rv.rating)}
                      <div style={{ fontSize: 12 }}>{rv.comment}</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="button" className="ibro-btn-outline" onClick={() => { setEditingReviewId(rv.id); setReviewRating(rv.rating); setReviewComment(rv.comment); }}>Edit</button>
                      <button type="button" className="ibro-btn-outline" onClick={() => void handleDeleteReview(rv.id)}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "wishlist" && (
              <div className="ibro-card">
                <h2 style={{ margin: "0 0 12px", fontSize: 18, fontWeight: 800 }}>Wishlist ({wishlistIds.length})</h2>
                {wishlistIds.map((id) => (
                  <div key={id} className="ibro-order-item" style={{ marginBottom: 8 }}>
                    <span>Product #{id}</span>
                    <button
                      type="button"
                      className="ibro-btn-outline"
                      onClick={() => {
                        const next = wishlistIds.filter((x) => x !== id);
                        setWishlistIds(next);
                        localStorage.setItem("ibro_wishlist", JSON.stringify(next));
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "addresses" && (
              <div className="ibro-card" style={{ display: "grid", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Address Book</h2>
                <form onSubmit={handleAddAddress} style={{ display: "grid", gap: 8 }}>
                  <input required className="ibro-input" placeholder="Full Name" value={addrForm.full_name} onChange={(e) => setAddrForm({ ...addrForm, full_name: e.target.value })} />
                  <input required className="ibro-input" placeholder="Mobile Number" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} />
                  <input required className="ibro-input" placeholder="Division" value={addrForm.division} onChange={(e) => setAddrForm({ ...addrForm, division: e.target.value })} />
                  <input required className="ibro-input" placeholder="District" value={addrForm.district} onChange={(e) => setAddrForm({ ...addrForm, district: e.target.value })} />
                  <input required className="ibro-input" placeholder="Upazila / Thana" value={addrForm.upazila} onChange={(e) => setAddrForm({ ...addrForm, upazila: e.target.value })} />
                  <input required className="ibro-input" placeholder="Full Delivery Address" value={addrForm.full_address} onChange={(e) => setAddrForm({ ...addrForm, full_address: e.target.value })} />
                  <button type="submit" className="ibro-btn-green" style={{ width: "fit-content" }}>+ Add Address</button>
                </form>
                {addresses.map((a) => (
                  <div key={a.id} className="ibro-order-item">
                    <div style={{ fontSize: 12.5 }}>
                      <strong>{a.full_name}</strong> ({a.phone}) — {a.full_address}, {a.upazila}, {a.district}
                    </div>
                    <button type="button" className="ibro-btn-outline" onClick={() => void handleDeleteAddress(a.id)}>Delete</button>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "points" && (
              <div className="ibro-card" style={{ display: "grid", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>My Points &amp; Rewards</h2>
                <div style={{ fontSize: 13 }}>
                  Earned: <strong>{stats.totalEarned}</strong> • Available: <strong>{stats.availablePoints}</strong> • Used: <strong>{pointsRedeemed}</strong>
                </div>
                <button
                  type="button"
                  disabled={stats.availablePoints < 100}
                  className="ibro-btn-green"
                  style={{ width: "fit-content" }}
                  onClick={() => {
                    setPointsRedeemed((p) => p + 100);
                    setMsg("✅ 100 Points Redeem হয়েছে।");
                  }}
                >
                  Redeem 100 Points
                </button>
              </div>
            )}

            {activeTab === "notifications" && (
              <div className="ibro-card" style={{ display: "grid", gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Notifications</h2>
                {notifications.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: "#5B6E66" }}>কোনো নোটিফিকেশন নেই।</div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="ibro-order-item">
                      <div>
                        <strong>{n.title}</strong>
                        <div style={{ fontSize: 12 }}>{n.body}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "settings" && (
              <div className="ibro-card" style={{ display: "grid", gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Settings</h2>
                <form onSubmit={handlePasswordChange} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input type="password" className="ibro-input" style={{ maxWidth: 280 }} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New Password (min 8 chars)" />
                  <button type="submit" className="ibro-btn-green">Change Password</button>
                </form>
                <div style={{ display: "flex", gap: 16, fontSize: 12.5 }}>
                  <label><input type="checkbox" checked={emailPrefs} onChange={(e) => setEmailPrefs(e.target.checked)} /> Email Preferences</label>
                  <label><input type="checkbox" checked={notifPrefs} onChange={(e) => setNotifPrefs(e.target.checked)} /> Notification Preferences</label>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input className="ibro-input" style={{ maxWidth: 280 }} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Delete Account Request reason..." />
                  <button type="button" className="ibro-btn-outline" onClick={() => setMsg("📩 Delete Account Request সাবমিট হয়েছে।")}>Request Delete Account</button>
                </div>
              </div>
            )}

            {activeTab === "support" && (
              <div className="ibro-card" style={{ display: "grid", gap: 10, fontSize: 12.5 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Customer Support</h2>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <a href={waHref} target="_blank" rel="noreferrer" className="ibro-btn-green">WhatsApp Support</a>
                  <button type="button" className="ibro-btn-outline" onClick={() => setActiveTab("chat")}>Live Support Chat</button>
                </div>
                <div>Email: support@ibrofashion.com • Hotline: +880 1700-000000</div>
              </div>
            )}

            {activeTab === "chat" && (
              <div className="ibro-card" style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>💬 Support Chat</h2>
                    <div style={{ fontSize: 11.5, color: "#5B6E66" }}>
                      ID: <strong>{customerCode}</strong> — Telegram গ্রুপে রিপ্লাই দিলে শুধু এই প্রোফাইলেই আসবে।
                    </div>
                  </div>
                  <button type="button" className="ibro-btn-outline" onClick={() => void loadChatMessages()}>🔄 Refresh</button>
                </div>
                <div style={{ height: 320, overflowY: "auto", background: "#FAF9F5", borderRadius: 16, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                  {chatMessages.length === 0 ? (
                    <div style={{ margin: "auto", fontSize: 12, color: "#5B6E66" }}>মেসেজ লিখুন—সরাসরি Telegram গ্রুপে যাবে।</div>
                  ) : (
                    chatMessages.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          maxWidth: "78%",
                          alignSelf: m.sender === "customer" ? "flex-end" : "flex-start",
                          background: m.sender === "customer" ? FOREST : "#FFFFFF",
                          color: m.sender === "customer" ? "#FFFFFF" : FOREST,
                          border: m.sender === "customer" ? "none" : "1px solid #E5DEC9",
                          borderRadius: 14,
                          padding: "9px 13px",
                          fontSize: 12.5,
                        }}
                      >
                        <div style={{ fontSize: 10, opacity: 0.75, marginBottom: 2 }}>
                          {m.sender === "customer" ? `You (${m.customer_code})` : "IBRO Support"}
                        </div>
                        {m.message}
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChat} style={{ display: "flex", gap: 8 }}>
                  <input className="ibro-input" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="মেসেজ লিখুন..." />
                  <button type="submit" disabled={sendingChat} className="ibro-btn-green">
                    {sendingChat ? "Sending..." : "Send"}
                  </button>
                </form>
              </div>
            )}

            {selectedOrder && (
              <div
                onClick={() => setSelectedOrder(null)}
                style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 60 }}
              >
                <div onClick={(e) => e.stopPropagation()} className="ibro-card" style={{ maxWidth: 460, width: "100%", display: "grid", gap: 8, fontSize: 12.5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h3 style={{ margin: 0 }}>Order #{selectedOrder.order_number}</h3>
                    <button type="button" className="ibro-btn-outline" onClick={() => setSelectedOrder(null)}>Close</button>
                  </div>
                  <div>Status: <strong>{selectedOrder.hub_status || selectedOrder.order_status}</strong></div>
                  <div>Payment: <strong>{selectedOrder.payment_method || "COD"}</strong> ({selectedOrder.payment_status})</div>
                  <div>Total: <strong>৳{Number(selectedOrder.total || 0).toLocaleString("en-BD")}</strong></div>
                  <div>Address: <strong>{selectedOrder.delivery_address || "N/A"}</strong></div>
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      <footer className="ibro-footer">
        <div className="ibro-footer-inner">
          <div>
            <div style={{ fontWeight: 800, fontSize: 16 }}>IBRO Fashion House</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.75)" }}>“Style that feels like you.”</div>
          </div>
          <div>© 2026 IBRO Fashion House. All Rights Reserved.</div>
        </div>
      </footer>
    </div>
  );
}
