"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_SETTINGS,
  OrderItem,
  OrderRecord,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";
import { getSupabaseClient } from "@/lib/supabase";

interface ExtendedStoreSettings extends Omit<StoreSettings, "heroMediaType" | "discountMediaType"> {
  heroMediaType?: "image" | "video" | "3d" | "3d_video" | string;
  discountMediaType?: "image" | "video" | "3d" | "3d_video" | string;
  footerLogoUrl?: string;
  aboutText?: string;
  showHeroBanner?: boolean;
  socialLinks?: {
    facebook?: string;
    instagram?: string;
    tiktok?: string;
    youtube?: string;
    whatsapp?: string;
  };
}

interface CustomerProfile {
  id: string;
  customer_code?: string;
  member_since?: string;
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number?: string;
  whatsapp_verified?: boolean;
  can_order?: boolean;
  can_review?: boolean;
  password_text: string;
  avatar_url?: string;
  address?: string;
  role?: string;
}

interface DeliveryAddressItem {
  id: string;
  customer_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  district: string;
  upazila_thana: string;
  full_address: string;
  is_default: boolean;
}

interface CustomerNotificationItem {
  id: string;
  customer_id: string;
  order_number?: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface ProductReview {
  id: string;
  product_id: string;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface BannerConfig {
  id: string;
  media_type: "image" | "video" | "3d_video";
  media_url: string;
  subtitle?: string;
  title?: string;
  description?: string;
  button_text?: string;
  button_link?: string;
  is_active: boolean;
}

type OrderCategoryKey =
  | "total"
  | "delivered"
  | "cancelled"
  | "returned"
  | "in_transit"
  | "partial";

type ProfileWorkspaceTab =
  | "dashboard"
  | "orders"
  | "tracking"
  | "history"
  | "addresses"
  | "alerts";

const BANGLADESH_64_DISTRICTS = [
  "Bagerhat", "Bandarban", "Barguna", "Barishal", "Bhola", "Bogura",
  "Brahmanbaria", "Chandpur", "Chapainawabganj", "Chattogram", "Chuadanga",
  "Cox's Bazar", "Cumilla", "Dhaka", "Dinajpur", "Faridpur", "Feni",
  "Gaibandha", "Gazipur", "Gopalganj", "Habiganj", "Jamalpur", "Jashore",
  "Jhalokati", "Jhenaidah", "Joypurhat", "Khagrachhari", "Khulna",
  "Kishoreganj", "Kurigram", "Kushtia", "Lakshmipur", "Lalmonirhat",
  "Madaripur", "Magura", "Manikganj", "Meherpur", "Moulvibazar", "Munshiganj",
  "Mymensingh", "Naogaon", "Narail", "Narayanganj", "Narsingdi", "Natore",
  "Netrokona", "Nilphamari", "Noakhali", "Pabna", "Panchagarh", "Patuakhali",
  "Pirojpur", "Rajbari", "Rajshahi", "Rangamati", "Rangpur", "Satkhira",
  "Shariatpur", "Sherpur", "Sirajganj", "Sunamganj", "Sylhet", "Tangail",
  "Thakurgaon",
];

const TRACKING_STEPS = [
  "Order Placed",
  "Processing",
  "Courier Assigned",
  "In Transit",
  "Out for Delivery",
  "Delivered",
] as const;

async function checkCustomerPermissions(
  customerId?: string,
  email?: string,
  phone?: string
): Promise<{ canOrder: boolean; canReview: boolean }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { canOrder: true, canReview: true };

  const filters: string[] = [];
  if (customerId) filters.push(`id.eq.${customerId}`);
  if (email) filters.push(`email.eq.${email.toLowerCase()}`);
  if (phone) filters.push(`phone.eq.${phone}`);

  if (filters.length === 0) return { canOrder: true, canReview: true };

  const { data } = await supabase
    .from("customer_profiles")
    .select("can_order, can_review")
    .or(filters.join(","))
    .maybeSingle();

  return {
    canOrder: data?.can_order !== false,
    canReview: data?.can_review !== false,
  };
}

function classifyOrder(rawStatus?: string): {
  category: OrderCategoryKey;
  badgeLabel: string;
  stepIndex: number;
  isFinalException?: "Returned" | "Cancelled";
} {
  const s = String(rawStatus || "Order Placed").toLowerCase().trim();

  if (s.includes("cancel")) {
    return { category: "cancelled", badgeLabel: "Cancelled", stepIndex: 1, isFinalException: "Cancelled" };
  }
  if (s.includes("partial")) {
    return { category: "partial", badgeLabel: "Partial Delivery", stepIndex: 5 };
  }
  if (s.includes("return")) {
    return { category: "returned", badgeLabel: "Returned", stepIndex: 4, isFinalException: "Returned" };
  }
  if (s.includes("deliver") && !s.includes("out")) {
    return { category: "delivered", badgeLabel: "Delivered", stepIndex: 5 };
  }
  if (s.includes("out for delivery") || s.includes("out_for_delivery")) {
    return { category: "in_transit", badgeLabel: "Out for Delivery", stepIndex: 4 };
  }
  if (
    s.includes("transit") ||
    s.includes("courier") ||
    s.includes("shipped") ||
    s.includes("booked") ||
    s.includes("pickup")
  ) {
    return {
      category: "in_transit",
      badgeLabel: s.includes("courier") || s.includes("booked") ? "Courier Assigned" : "In Transit",
      stepIndex: s.includes("courier") || s.includes("booked") ? 2 : 3,
    };
  }
  if (s.includes("process") || s.includes("confirm") || s.includes("pack")) {
    return { category: "in_transit", badgeLabel: "Processing", stepIndex: 1 };
  }
  return { category: "in_transit", badgeLabel: rawStatus || "Order Placed", stepIndex: 0 };
}

function formatShortDate(rawDate?: string): string {
  if (!rawDate) return "18 Dec 2026";
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getOrderPrimaryTitle(ord: any): string {
  const items = Array.isArray(ord?.items) ? ord.items : [];
  if (items.length > 0) {
    const first = items[0];
    const name = first?.name || first?.product_name || first?.title || "Item";
    const extra = items.length > 1 ? ` +${items.length - 1} more` : "";
    return `${name}${extra}`;
  }
  return ord?.product_name || ord?.notes || "Fashion Order";
}

function withCacheBust(url: string, versionKey?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const v = versionKey ?? Date.now();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(v))}`;
}

interface FullPageCustomerPortalProps {
  currentUser: CustomerProfile | null;
  orders: any[];
  loadingOrders: boolean;
  wishlistCount: number;
  authMode: "login" | "register";
  setAuthMode: (mode: "login" | "register") => void;
  authError: string;
  setAuthError: (v: string) => void;
  authMessage: string;
  authIdentifier: string;
  setAuthIdentifier: (v: string) => void;
  authPassword: string;
  setAuthPassword: (v: string) => void;
  regName: string;
  setRegName: (v: string) => void;
  regEmail: string;
  setRegEmail: (v: string) => void;
  regPhone: string;
  setRegPhone: (v: string) => void;
  regWhatsapp: string;
  setRegWhatsapp: (v: string) => void;
  hasWhatsappAccount: boolean;
  setHasWhatsappAccount: (v: boolean) => void;
  regDistrict: string;
  setRegDistrict: (v: string) => void;
  regAddress: string;
  setRegAddress: (v: string) => void;
  regPassword: string;
  setRegPassword: (v: string) => void;
  otpInput: string;
  setOtpInput: (v: string) => void;
  otpSent: boolean;
  otpVerified: boolean;
  setOtpVerified: (v: boolean) => void;
  otpStatusMsg: string;
  otpBusy: boolean;
  onSendWhatsappOtp: () => void;
  onVerifyWhatsappOtp: () => void;
  onRegisterSubmit: (e: React.FormEvent, finalAddressOverride?: string) => void;
  onLoginSubmit: (e: React.FormEvent) => void;
  onLogout: () => void;
  editName: string;
  setEditName: (v: string) => void;
  editPhone: string;
  setEditPhone: (v: string) => void;
  editAddress: string;
  setEditAddress: (v: string) => void;
  editPassword: string;
  setEditPassword: (v: string) => void;
  editAvatarUrl: string;
  uploadingAvatar: boolean;
  onAvatarUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSaveProfile: (e: React.FormEvent) => void;
  onSelectAddressForCheckout: (addr: string) => void;
  onBackToStore: () => void;
}

function FullPageCustomerPortal({
  currentUser,
  orders,
  loadingOrders,
  wishlistCount,
  authMode,
  setAuthMode,
  authError,
  setAuthError,
  authMessage,
  authIdentifier,
  setAuthIdentifier,
  authPassword,
  setAuthPassword,
  regName,
  setRegName,
  regEmail,
  setRegEmail,
  regPhone,
  setRegPhone,
  regWhatsapp,
  setRegWhatsapp,
  hasWhatsappAccount,
  setHasWhatsappAccount,
  regDistrict,
  setRegDistrict,
  regAddress,
  setRegAddress,
  regPassword,
  setRegPassword,
  otpInput,
  setOtpInput,
  otpSent,
  otpVerified,
  setOtpVerified,
  otpStatusMsg,
  otpBusy,
  onSendWhatsappOtp,
  onVerifyWhatsappOtp,
  onRegisterSubmit,
  onLoginSubmit,
  onLogout,
  editName,
  setEditName,
  editPhone,
  setEditPhone,
  editAddress,
  setEditAddress,
  editPassword,
  setEditPassword,
  editAvatarUrl,
  uploadingAvatar,
  onAvatarUpload,
  onSaveProfile,
  onSelectAddressForCheckout,
  onBackToStore,
}: FullPageCustomerPortalProps) {
  const [activeTab, setActiveTab] = useState<ProfileWorkspaceTab>("dashboard");
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [selectedOrderFilter, setSelectedOrderFilter] = useState<"all" | OrderCategoryKey>("all");
  const [selectedTrackingOrderId, setSelectedTrackingOrderId] = useState<string>("");
  const [copiedTracking, setCopiedTracking] = useState(false);

  const [addresses, setAddresses] = useState<DeliveryAddressItem[]>([]);
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrRecipient, setAddrRecipient] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrDistrict, setAddrDistrict] = useState("Dhaka");
  const [addrThana, setAddrThana] = useState("");
  const [addrFull, setAddrFull] = useState("");
  const [addrNotice, setAddrNotice] = useState("");
  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>([]);

  useEffect(() => {
    if (!currentUser) return;
    setAddrRecipient(currentUser.full_name || "");
    setAddrPhone(currentUser.phone || "");
    const addrKey = `ibro_addresses_${currentUser.id}`;
    const notifKey = `ibro_notifications_${currentUser.id}`;

    try {
      const localAddr = JSON.parse(localStorage.getItem(addrKey) || "[]");
      if (Array.isArray(localAddr)) setAddresses(localAddr);
      const localNotif = JSON.parse(localStorage.getItem(notifKey) || "[]");
      if (Array.isArray(localNotif)) setNotifications(localNotif);
    } catch {
      // ignore
    }

    const supabase = getSupabaseClient();
    if (supabase) {
      supabase
        .from("customer_addresses")
        .select("*")
        .eq("customer_id", currentUser.id)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false })
        .then(({ data, error }) => {
          if (!error && Array.isArray(data)) {
            setAddresses(data as DeliveryAddressItem[]);
            localStorage.setItem(addrKey, JSON.stringify(data));
          }
        });

      supabase
        .from("notifications")
        .select("*")
        .eq("customer_id", currentUser.id)
        .order("created_at", { ascending: false })
        .then(({ data, error }) => {
          if (!error && Array.isArray(data)) {
            setNotifications(data as CustomerNotificationItem[]);
            localStorage.setItem(notifKey, JSON.stringify(data));
          }
        });
    }
  }, [currentUser]);

  const safeOrders = useMemo<any[]>(
    () => (Array.isArray(orders) ? orders : []),
    [orders]
  );

  const stats = useMemo(() => {
    let delivered = 0;
    let cancelled = 0;
    let returned = 0;
    let inTransit = 0;
    let partial = 0;
    for (const ord of safeOrders) {
      const raw = ord?.order_status || ord?.status || ord?.courier_status || "Order Placed";
      const cls = classifyOrder(raw);
      if (cls.category === "delivered") delivered += 1;
      else if (cls.category === "cancelled") cancelled += 1;
      else if (cls.category === "returned") returned += 1;
      else if (cls.category === "partial") partial += 1;
      else inTransit += 1;
    }
    const finalized = delivered + cancelled;
    return {
      total: safeOrders.length,
      delivered,
      cancelled,
      returned,
      inTransit,
      partial,
      finalized,
      successRate: finalized > 0 ? Math.round((delivered / finalized) * 100) : 0,
      cancelRate: finalized > 0 ? Math.round((cancelled / finalized) * 100) : 0,
    };
  }, [safeOrders]);

  const historyOrders = useMemo<any[]>(
    () =>
      safeOrders.filter((ord: any) => {
        const cat = classifyOrder(
          ord?.order_status || ord?.status || ord?.courier_status
        ).category;
        return cat === "delivered" || cat === "returned" || cat === "cancelled";
      }),
    [safeOrders]
  );

  const filteredMyOrders = useMemo<any[]>(() => {
    if (selectedOrderFilter === "all" || selectedOrderFilter === "total") {
      return safeOrders;
    }
    return safeOrders.filter(
      (ord: any) =>
        classifyOrder(ord?.order_status || ord?.status || ord?.courier_status)
          .category === selectedOrderFilter
    );
  }, [safeOrders, selectedOrderFilter]);

  const activeTrackedOrder = useMemo<any>(() => {
    if (safeOrders.length === 0) return null;
    if (selectedTrackingOrderId) {
      const found = safeOrders.find(
        (o: any) => String(o?.id || o?.order_number) === selectedTrackingOrderId
      );
      if (found) return found;
    }
    return safeOrders[0];
  }, [safeOrders, selectedTrackingOrderId]);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setAddrNotice("");
    if (!addrRecipient.trim() || !addrPhone.trim() || !addrFull.trim()) {
      setAddrNotice("প্রাপকের নাম, ফোন ও ঠিকানা দিন।");
      return;
    }
    const item: DeliveryAddressItem = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `addr-${Date.now()}`,
      customer_id: currentUser.id,
      label: addrLabel || "Home",
      recipient_name: addrRecipient.trim(),
      phone: addrPhone.trim(),
      district: addrDistrict || "Dhaka",
      upazila_thana: addrThana.trim(),
      full_address: addrFull.trim(),
      is_default: addresses.length === 0,
    };
    const next = [item, ...addresses];
    setAddresses(next);
    localStorage.setItem(`ibro_addresses_${currentUser.id}`, JSON.stringify(next));
    const supabase = getSupabaseClient();
    if (supabase) await supabase.from("customer_addresses").insert(item);
    onSelectAddressForCheckout(
      [item.full_address, item.upazila_thana, item.district].filter(Boolean).join(", ")
    );
    setAddrThana("");
    setAddrFull("");
    setAddrNotice("নতুন ঠিকানা সংরক্ষণ করা হয়েছে।");
  };

  const handleSetDefaultAddress = async (target: DeliveryAddressItem) => {
    if (!currentUser) return;
    const next = addresses.map((a: DeliveryAddressItem) => ({
      ...a,
      is_default: a.id === target.id,
    }));
    setAddresses(next);
    localStorage.setItem(`ibro_addresses_${currentUser.id}`, JSON.stringify(next));
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase
        .from("customer_addresses")
        .update({ is_default: false })
        .eq("customer_id", currentUser.id);
      await supabase
        .from("customer_addresses")
        .update({ is_default: true })
        .eq("id", target.id);
    }
    onSelectAddressForCheckout(
      [target.full_address, target.upazila_thana, target.district].filter(Boolean).join(", ")
    );
  };

  const handleMarkNotifRead = async (id: string) => {
    if (!currentUser) return;
    const next = notifications.map((n: CustomerNotificationItem) =>
      n.id === id ? { ...n, is_read: true } : n
    );
    setNotifications(next);
    localStorage.setItem(`ibro_notifications_${currentUser.id}`, JSON.stringify(next));
    const supabase = getSupabaseClient();
    if (supabase) await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  };

  const unreadCount = notifications.filter((n: CustomerNotificationItem) => !n.is_read).length;

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px 14px",
    borderRadius: "12px",
    backgroundColor: "#FCF9F7",
    border: "1px solid #DFD1C7",
    color: "#26211F",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
  };
  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "12px",
    fontWeight: 600,
    color: "#4B413C",
    marginBottom: "6px",
  };
  const cardStyle: React.CSSProperties = {
    backgroundColor: "#FFFFFF",
    border: "1px solid #EFE6DF",
    borderRadius: "20px",
    padding: "24px",
    boxShadow: "0 4px 18px rgba(38, 33, 31, 0.04)",
  };
  const subCardStyle: React.CSSProperties = {
    backgroundColor: "#FCF9F7",
    border: "1px solid #EFE6DF",
    borderRadius: "16px",
    padding: "16px",
  };

  return (
    <section style={{ minHeight: "calc(100vh - 64px)", width: "100%", backgroundColor: "#FCF9F7", color: "#26211F", padding: "28px 16px 56px", boxSizing: "border-box" }}>
      <div style={{ maxWidth: "1120px", margin: "0 auto" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px", borderBottom: "1px solid #EFE6DF", paddingBottom: "16px", marginBottom: "24px" }}>
          <div>
            <p style={{ fontSize: "11px", letterSpacing: "0.18em", textTransform: "uppercase", color: "#8A6A62", fontWeight: 600, margin: 0 }}>
              IBRO FASHION HOUSE · CUSTOMER WORKSPACE
            </p>
            <h1 className="font-serif" style={{ fontSize: "26px", fontWeight: 600, color: "#26211F", margin: "4px 0 0 0" }}>
              {currentUser ? "Customer Profile & Parcel Hub" : "Customer Registration & Account"}
            </h1>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button type="button" onClick={onBackToStore} style={{ padding: "9px 16px", borderRadius: "999px", backgroundColor: "#FFFFFF", border: "1px solid #DFD1C7", color: "#26211F", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
              ← Back to Storefront
            </button>
            {currentUser && (
              <button type="button" onClick={onLogout} style={{ padding: "9px 16px", borderRadius: "999px", backgroundColor: "#FBE9E7", border: "1px solid #E8C5C0", color: "#9E3B3B", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
                Logout
              </button>
            )}
          </div>
        </div>

        {!currentUser ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "24px", alignItems: "start" }}>
            <div style={cardStyle}>
              <span style={{ display: "inline-block", padding: "6px 12px", borderRadius: "999px", backgroundColor: "#F5EAE7", border: "1px solid #EBDAD5", color: "#9E6B6B", fontSize: "12px", fontWeight: 600 }}>
                ✦ Full-Screen Customer Portal
              </span>
              <h2 className="font-serif" style={{ fontSize: "28px", fontWeight: 600, color: "#26211F", lineHeight: 1.3, margin: "18px 0 12px 0" }}>
                আপনার অর্ডার, লাইভ পার্সেল ট্র্যাকিং ও ঠিকানা এক জায়গায়
              </h2>
              <p style={{ fontSize: "14px", color: "#594E48", lineHeight: 1.65, margin: 0 }}>
                প্রোফাইল তৈরি বা লগইন করলে পুরো স্ক্রিনজুড়ে ড্যাশবোর্ড, ডেলিভারি পারফরম্যান্স, কুরিয়ার ট্র্যাকিং ও অর্ডার হিস্ট্রি দেখতে পারবেন।
              </p>
            </div>

            <div style={cardStyle}>
              {authMessage && (
                <div style={{ marginBottom: "16px", padding: "12px 14px", borderRadius: "12px", backgroundColor: "#FDF6E9", border: "1px solid #EED5A3", color: "#8A5A14", fontSize: "13px", fontWeight: 500 }}>
                  {authMessage}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", padding: "5px", borderRadius: "999px", backgroundColor: "#F6EFEA", border: "1px solid #EFE6DF", marginBottom: "22px" }}>
                <button type="button" onClick={() => { setAuthError(""); setAuthMode("register"); }} style={{ padding: "10px", borderRadius: "999px", border: "none", backgroundColor: authMode === "register" ? "#9E6B6B" : "transparent", color: authMode === "register" ? "#FFFFFF" : "#594E48", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>
                  Create Customer Profile
                </button>
                <button type="button" onClick={() => { setAuthError(""); setAuthMode("login"); }} style={{ padding: "10px", borderRadius: "999px", border: "none", backgroundColor: authMode === "login" ? "#9E6B6B" : "transparent", color: authMode === "login" ? "#FFFFFF" : "#594E48", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>
                  Login to Account
                </button>
              </div>

              {authMode === "register" ? (
                <form
                  onSubmit={(e) => {
                    const combined = regAddress.trim().includes(regDistrict)
                      ? regAddress.trim()
                      : `${regAddress.trim()}${regAddress.trim() ? ", " : ""}${regDistrict}`;
                    onRegisterSubmit(e, combined);
                  }}
                  style={{ display: "flex", flexDirection: "column", gap: "15px" }}
                >
                  <div>
                    <label style={labelStyle}>পূর্ণ নাম *</label>
                    <input required type="text" value={regName} onChange={(e) => setRegName(e.target.value)} style={inputStyle} />
                  </div>
                  <div>
                    <label style={labelStyle}>মোবাইল নম্বর *</label>
                    <input required type="tel" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} style={inputStyle} />
                  </div>

                  <div style={{ padding: "14px", borderRadius: "16px", backgroundColor: "#FCF9F7", border: otpVerified ? "1px solid #86C7A8" : "1px solid #E5D8CE", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <label style={{ ...labelStyle, marginBottom: 0 }}>
                      WhatsApp নম্বর * <span style={{ color: "#9E6B6B", fontWeight: 700 }}>(WhatsApp নম্বর বাধ্যতামূলক)</span>
                    </label>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <input required type="tel" value={regWhatsapp} onChange={(e) => { setRegWhatsapp(e.target.value); setOtpVerified(false); }} style={{ ...inputStyle, backgroundColor: "#FFFFFF", flex: "1 1 190px" }} />
                      <button type="button" disabled={otpBusy || otpVerified} onClick={onSendWhatsappOtp} style={{ padding: "0 18px", height: "42px", borderRadius: "999px", border: "none", backgroundColor: otpVerified ? "#2E7D5B" : "#9E6B6B", color: "#FFFFFF", fontSize: "12px", fontWeight: 600, cursor: otpVerified ? "default" : "pointer" }}>
                        {otpVerified ? "✓ Verified" : otpBusy ? "Sending..." : "Send OTP"}
                      </button>
                    </div>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "#4B413C", cursor: "pointer" }}>
                      <input type="checkbox" checked={hasWhatsappAccount} onChange={(e) => { setHasWhatsappAccount(e.target.checked); setAuthError(""); }} />
                      <span>এই নম্বরে সক্রিয় WhatsApp অ্যাকাউন্ট রয়েছে</span>
                    </label>
                    {otpSent && !otpVerified && (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <input type="text" maxLength={6} value={otpInput} onChange={(e) => setOtpInput(e.target.value.replace(/[^0-9]/g, ""))} style={{ ...inputStyle, backgroundColor: "#FFFFFF", flex: "1 1 160px" }} />
                        <button type="button" disabled={otpBusy} onClick={onVerifyWhatsappOtp} style={{ padding: "0 18px", height: "42px", borderRadius: "999px", border: "none", backgroundColor: "#26211F", color: "#FFFFFF", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
                          {otpBusy ? "Verifying..." : "Verify OTP"}
                        </button>
                      </div>
                    )}
                    {otpStatusMsg && <p style={{ margin: 0, fontSize: "12px", color: otpVerified ? "#2E7D5B" : "#8A5A14", fontWeight: 600 }}>{otpStatusMsg}</p>}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "14px" }}>
                    <div>
                      <label style={labelStyle}>ইমেইল ঠিকানা *</label>
                      <input required type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>পাসওয়ার্ড *</label>
                      <div style={{ position: "relative" }}>
                        <input required type={showRegPassword ? "text" : "password"} value={regPassword} onChange={(e) => setRegPassword(e.target.value)} style={{ ...inputStyle, paddingRight: "42px" }} />
                        <button type="button" onClick={() => setShowRegPassword((p) => !p)} style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", background: "transparent", border: "none", cursor: "pointer" }}>
                          {showRegPassword ? "🙈" : "👁️"}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label style={labelStyle}>জেলা নির্বাচন করুন (৬৪ জেলা) *</label>
                    <select value={regDistrict} onChange={(e) => setRegDistrict(e.target.value)} style={inputStyle}>
                      {BANGLADESH_64_DISTRICTS.map((dist) => <option key={dist} value={dist}>{dist}</option>)}
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>বিস্তারিত ডেলিভারি ঠিকানা (থানা/এলাকা)</label>
                    <input type="text" value={regAddress} onChange={(e) => setRegAddress(e.target.value)} style={inputStyle} />
                  </div>

                  {authError && <p style={{ fontSize: "13px", color: "#9E3B3B", backgroundColor: "#FBE9E7", border: "1px solid #E8C5C0", padding: "10px 12px", borderRadius: "12px", margin: 0 }}>{authError}</p>}

                  <button type="submit" style={{ width: "100%", padding: "13px", borderRadius: "999px", border: "none", backgroundColor: "#9E6B6B", color: "#FFFFFF", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>
                    Create Profile &amp; Open Dashboard
                  </button>
                </form>
              ) : (
                <form onSubmit={onLoginSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div>
                    <label style={labelStyle}>Email, Phone বা WhatsApp Number</label>
                    <input required type="text" value={authIdentifier} onChange={(e) => setAuthIdentifier(e.target.value)} style={inputStyle} />
                  </div>
                  <div>
                    <label style={labelStyle}>Password</label>
                    <div style={{ position: "relative" }}>
                      <input required type={showLoginPassword ? "text" : "password"} value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} style={{ ...inputStyle, paddingRight: "42px" }} />
                      <button type="button" onClick={() => setShowLoginPassword((p) => !p)} style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", background: "transparent", border: "none", cursor: "pointer" }}>
                        {showLoginPassword ? "🙈" : "👁️"}
                      </button>
                    </div>
                  </div>
                  {authError && <p style={{ fontSize: "13px", color: "#9E3B3B", backgroundColor: "#FBE9E7", border: "1px solid #E8C5C0", padding: "10px 12px", borderRadius: "12px", margin: 0 }}>{authError}</p>}
                  <button type="submit" style={{ width: "100%", padding: "13px", borderRadius: "999px", border: "none", backgroundColor: "#9E6B6B", color: "#FFFFFF", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>
                    Login to Dashboard
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={cardStyle}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                  {editAvatarUrl || currentUser.avatar_url ? (
                    <img src={editAvatarUrl || currentUser.avatar_url || ""} alt={currentUser.full_name} style={{ width: "64px", height: "64px", borderRadius: "999px", objectFit: "cover", border: "1px solid #DFD1C7" }} />
                  ) : (
                    <div style={{ width: "64px", height: "64px", borderRadius: "999px", backgroundColor: "#F5EAE7", color: "#9E6B6B", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "24px", fontWeight: 700 }}>
                      {(currentUser.full_name || "I").slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h2 className="font-serif" style={{ margin: 0, fontSize: "22px", fontWeight: 600, color: "#26211F" }}>{currentUser.full_name}</h2>
                    <p style={{ margin: "3px 0 0 0", fontSize: "13px", color: "#4B413C" }}>
                      {currentUser.phone}{currentUser.whatsapp_number ? ` · WhatsApp: ${currentUser.whatsapp_number}` : ""}
                    </p>
                    <p style={{ margin: "2px 0 0 0", fontSize: "13px", color: "#7E7068" }}>{currentUser.email}</p>
                    <span style={{ display: "inline-block", marginTop: "6px", fontSize: "12px", color: "#2E7D5B", fontWeight: 600 }}>
                      ✓ Verified Customer{currentUser.whatsapp_verified ? " & WhatsApp" : ""}
                    </span>
                  </div>
                </div>
                <button type="button" onClick={() => setIsEditingProfile((p) => !p)} style={{ width: "40px", height: "40px", borderRadius: "999px", backgroundColor: "#F6EFEA", border: "1px solid #E5D8CE", color: "#26211F", cursor: "pointer", fontSize: "16px" }}>
                  ✎
                </button>
              </div>

              {isEditingProfile && (
                <form onSubmit={onSaveProfile} style={{ marginTop: "18px", paddingTop: "18px", borderTop: "1px solid #EFE6DF", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
                  <div><label style={labelStyle}>Full Name</label><input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} style={inputStyle} /></div>
                  <div><label style={labelStyle}>Phone</label><input type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} style={inputStyle} /></div>
                  <div><label style={labelStyle}>Address</label><input type="text" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} style={inputStyle} /></div>
                  <div><label style={labelStyle}>Password</label><input type="text" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} style={inputStyle} /></div>
                  <div style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                    <label style={{ padding: "8px 14px", borderRadius: "999px", backgroundColor: "#F6EFEA", border: "1px solid #DFD1C7", color: "#26211F", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
                      {uploadingAvatar ? "Uploading..." : "Change Avatar"}
                      <input type="file" accept="image/*" onChange={onAvatarUpload} style={{ display: "none" }} />
                    </label>
                    <button type="submit" style={{ padding: "9px 20px", borderRadius: "999px", border: "none", backgroundColor: "#9E6B6B", color: "#FFFFFF", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>Save Profile</button>
                  </div>
                </form>
              )}
            </div>

            <div style={{ backgroundColor: "#F6EFEA", border: "1px solid #EFE6DF", borderRadius: "18px", padding: "8px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "6px" }}>
              {(
                [
                  { key: "dashboard", label: "Dashboard", icon: "⊞" },
                  { key: "orders", label: "My Orders", icon: "◫" },
                  { key: "tracking", label: "Tracking", icon: "🚚" },
                  { key: "history", label: "History", icon: "↺" },
                  { key: "addresses", label: "Addresses", icon: "📍" },
                  { key: "alerts", label: unreadCount > 0 ? `Alerts (${unreadCount})` : "Alerts", icon: "🔔" },
                ] as const
              ).map((t) => {
                const active = activeTab === t.key;
                return (
                  <button type="button" key={t.key} onClick={() => setActiveTab(t.key)} style={{ padding: "10px 8px", borderRadius: "12px", border: active ? "1px solid #DFD1C7" : "1px solid transparent", backgroundColor: active ? "#FFFFFF" : "transparent", color: active ? "#26211F" : "#6E6058", fontSize: "12px", fontWeight: 600, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
                    <span>{t.icon}</span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTab === "dashboard" && (
              <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "20px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
                  {[
                    { key: "total", label: "Total Orders", value: stats.total, icon: "🛍️" },
                    { key: "delivered", label: "Delivered", value: stats.delivered, icon: "📦" },
                    { key: "cancelled", label: "Cancelled", value: stats.cancelled, icon: "✕" },
                    { key: "returned", label: "Returned", value: stats.returned, icon: "↩" },
                    { key: "in_transit", label: "In Transit", value: stats.inTransit, icon: "🚚" },
                    { key: "partial", label: "Partial Delivery", value: stats.partial, icon: "◰" },
                  ].map((card) => (
                    <button type="button" key={card.key} onClick={() => { setSelectedOrderFilter(card.key === "total" ? "all" : (card.key as OrderCategoryKey)); setActiveTab("orders"); }} style={{ ...subCardStyle, display: "flex", alignItems: "center", justifyContent: "space-between", textAlign: "left", cursor: "pointer" }}>
                      <div>
                        <span style={{ display: "block", fontSize: "14px", marginBottom: "8px" }}>{card.icon}</span>
                        <span style={{ fontSize: "13px", color: "#4B413C", fontWeight: 500 }}>{card.label}</span>
                      </div>
                      <strong style={{ fontSize: "22px", fontWeight: 800, color: "#26211F" }}>{card.value}</strong>
                    </button>
                  ))}
                </div>
                <p style={{ margin: 0, fontSize: "12px", color: "#7E7068" }}>
                  Saved Items: {wishlistCount} · Success Rate: {stats.successRate}%
                </p>
              </div>
            )}

            {activeTab === "orders" && (
              <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
                {loadingOrders ? (
                  <p style={{ textAlign: "center", color: "#7E7068", fontSize: "12px" }}>Loading orders...</p>
                ) : filteredMyOrders.length === 0 ? (
                  <p style={{ textAlign: "center", color: "#7E7068", fontSize: "12px" }}>কোনো অর্ডার পাওয়া যায়নি।</p>
                ) : (
                  filteredMyOrders.map((ord: any) => {
                    const cls = classifyOrder(ord?.order_status || ord?.status || ord?.courier_status);
                    return (
                      <div key={String(ord?.id || ord?.order_number)} style={subCardStyle}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <strong>{ord?.order_number}</strong>
                          <span style={{ fontSize: "11px", color: "#9E6B6B", fontWeight: 600 }}>{cls.badgeLabel}</span>
                        </div>
                        <div style={{ marginTop: "6px", fontSize: "13px" }}>{getOrderPrimaryTitle(ord)}</div>
                        <div style={{ marginTop: "6px", display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
                          <span>{formatShortDate(ord?.created_at)}</span>
                          <strong>৳{Number(ord?.total || 0).toLocaleString("en-BD")}</strong>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === "tracking" && (
              <div style={cardStyle}>
                {!activeTrackedOrder ? (
                  <p style={{ textAlign: "center", color: "#7E7068", fontSize: "12px" }}>ট্র্যাক করার মতো কোনো অর্ডার নেই।</p>
                ) : (
                  <div style={{ ...subCardStyle, display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>{activeTrackedOrder?.order_number}</strong>
                      <button type="button" onClick={() => { navigator.clipboard?.writeText(String(activeTrackedOrder?.tracking_code || activeTrackedOrder?.order_number)); setCopiedTracking(true); setTimeout(() => setCopiedTracking(false), 1800); }} style={{ padding: "5px 12px", borderRadius: "999px", border: "1px solid #DFD1C7", backgroundColor: "#FFF", fontSize: "11px", cursor: "pointer" }}>
                        {copiedTracking ? "✓ Copied" : "Copy ID"}
                      </button>
                    </div>
                    {safeOrders.length > 1 && (
                      <select value={selectedTrackingOrderId || String(activeTrackedOrder?.id || activeTrackedOrder?.order_number)} onChange={(e) => setSelectedTrackingOrderId(e.target.value)} style={inputStyle}>
                        {safeOrders.map((o: any) => (
                          <option key={String(o?.id || o?.order_number)} value={String(o?.id || o?.order_number)}>
                            {o?.order_number} — {getOrderPrimaryTitle(o)}
                          </option>
                        ))}
                      </select>
                    )}
                    {(() => {
                      const cls = classifyOrder(activeTrackedOrder?.order_status || activeTrackedOrder?.status || activeTrackedOrder?.courier_status);
                      return TRACKING_STEPS.map((step, i) => (
                        <div key={step} style={{ fontSize: "12px", color: i <= cls.stepIndex ? "#26211F" : "#7E7068", fontWeight: i <= cls.stepIndex ? 600 : 400 }}>
                          {i <= cls.stepIndex ? "✓" : "○"} {step}
                        </div>
                      ));
                    })()}
                  </div>
                )}
              </div>
            )}

            {activeTab === "history" && (
              <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "10px" }}>
                {historyOrders.length === 0 ? (
                  <p style={{ textAlign: "center", color: "#7E7068", fontSize: "12px" }}>কোনো হিস্ট্রি নেই।</p>
                ) : (
                  historyOrders.map((ord: any) => (
                    <div key={String(ord?.id || ord?.order_number)} style={subCardStyle}>
                      <strong>{ord?.order_number}</strong> — {getOrderPrimaryTitle(ord)} (৳{Number(ord?.total || 0).toLocaleString("en-BD")})
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "addresses" && (
              <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "14px" }}>
                <form onSubmit={handleAddAddress} style={{ ...subCardStyle, display: "flex", flexDirection: "column", gap: "10px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px" }}>
                    <select value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} style={inputStyle}><option value="Home">Home</option><option value="Office">Office</option></select>
                    <input type="text" value={addrRecipient} onChange={(e) => setAddrRecipient(e.target.value)} style={inputStyle} />
                    <input type="tel" value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} style={inputStyle} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px" }}>
                    <select value={addrDistrict} onChange={(e) => setAddrDistrict(e.target.value)} style={inputStyle}>{BANGLADESH_64_DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}</select>
                    <input type="text" value={addrThana} onChange={(e) => setAddrThana(e.target.value)} style={inputStyle} />
                  </div>
                  <input type="text" value={addrFull} onChange={(e) => setAddrFull(e.target.value)} style={inputStyle} />
                  {addrNotice && <p style={{ margin: 0, fontSize: "12px", color: "#2E7D5B" }}>{addrNotice}</p>}
                  <button type="submit" style={{ alignSelf: "flex-start", padding: "9px 18px", borderRadius: "999px", border: "none", backgroundColor: "#9E6B6B", color: "#FFF", fontSize: "12px", cursor: "pointer" }}>+ Save Address</button>
                </form>
                {addresses.map((addr: DeliveryAddressItem) => (
                  <div key={addr.id} style={{ ...subCardStyle, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ fontSize: "12px" }}>
                      <strong>{addr.label}</strong> · {addr.recipient_name} · {addr.phone}
                      <div style={{ color: "#7E7068" }}>{[addr.full_address, addr.upazila_thana, addr.district].filter(Boolean).join(", ")}</div>
                    </div>
                    {!addr.is_default && <button type="button" onClick={() => handleSetDefaultAddress(addr)} style={{ padding: "5px 10px", borderRadius: "999px", border: "1px solid #DFD1C7", backgroundColor: "#FFF", fontSize: "11px", cursor: "pointer" }}>Set Default</button>}
                  </div>
                ))}
              </div>
            )}

            {activeTab === "alerts" && (
              <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "10px" }}>
                {notifications.length === 0 ? (
                  <p style={{ fontSize: "12px", color: "#7E7068" }}>কোনো নোটিফিকেশন নেই।</p>
                ) : (
                  notifications.map((n: CustomerNotificationItem) => (
                    <div key={n.id} onClick={() => !n.is_read && handleMarkNotifRead(n.id)} style={{ padding: "12px", borderRadius: "12px", backgroundColor: n.is_read ? "#FCF9F7" : "#F5EAE7", border: "1px solid #EFE6DF", cursor: "pointer" }}>
                      <strong style={{ fontSize: "13px" }}>{n.title}</strong>
                      <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "#594E48" }}>{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const DEFAULT_CATEGORIES = [
  { name: "Dresses", filterKey: "Women" },
  { name: "Tops", filterKey: "Women" },
  { name: "Shirts & Tees", filterKey: "Men" },
  { name: "Jackets", filterKey: "All" },
  { name: "Panjabi & Ethnic", filterKey: "Men" },
  { name: "Accessories", filterKey: "All" },
];

export default function Home() {
  const [loadingStore, setLoadingStore] = useState(true);
  const [settings, setSettings] = useState<ExtendedStoreSettings>(DEFAULT_SETTINGS as ExtendedStoreSettings);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedVariants, setSelectedVariants] = useState<Record<string, { size: string; color: string }>>({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [dataVersion, setDataVersion] = useState<number>(Date.now());
  const [fullPageProfileOpen, setFullPageProfileOpen] = useState(false);

  const [heroBanner, setHeroBanner] = useState<BannerConfig>({
    id: "hero_banner",
    media_type: "image",
    media_url: DEFAULT_SETTINGS.heroBannerUrl,
    subtitle: DEFAULT_SETTINGS.heroBadge || "NEW COLLECTION",
    title: `${DEFAULT_SETTINGS.heroTitleLine1 || "Style That"} ${DEFAULT_SETTINGS.heroTitleItalic || "Feels Like You"}`,
    description: DEFAULT_SETTINGS.heroDescription,
    button_text: "Shop Now",
    button_link: "#shop",
    is_active: true,
  });

  const [currentUser, setCurrentUser] = useState<CustomerProfile | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [pendingProductAfterAuth, setPendingProductAfterAuth] = useState<ProductItem | null>(null);
  const [pendingReviewProductAfterAuth, setPendingReviewProductAfterAuth] = useState<ProductItem | null>(null);
  const [openCheckoutAfterAuth, setOpenCheckoutAfterAuth] = useState(false);

  const [authIdentifier, setAuthIdentifier] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
  const [hasWhatsappAccount, setHasWhatsappAccount] = useState(true);
  const [regDistrict, setRegDistrict] = useState("Dhaka");
  const [regAddress, setRegAddress] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [otpInput, setOtpInput] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpStatusMsg, setOtpStatusMsg] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editAvatarUrl, setEditAvatarUrl] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewModalProduct, setReviewModalProduct] = useState<ProductItem | null>(null);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState<string>("");
  const [reviewMessage, setReviewMessage] = useState<string>("");

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryZone, setDeliveryZone] = useState<"inside" | "outside">("inside");
  const [paymentMethod, setPaymentMethod] = useState<"bKash" | "Nagad" | "Rocket">("bKash");
  const [senderNumber, setSenderNumber] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{ orderNumber: string; total: number; advance: number } | null>(null);
  const [orderError, setOrderError] = useState("");

  const syncProfileForm = (user: CustomerProfile) => {
    const resolvedAddress = user.address || "";
    setCurrentUser({ ...user, address: resolvedAddress });
    setEditName(user.full_name || "");
    setEditPhone(user.phone || "");
    setEditAddress(resolvedAddress);
    setEditPassword(user.password_text || "");
    setEditAvatarUrl(user.avatar_url || "");
    setCustomerName(user.full_name || "");
    setPhone(user.phone || "");
    setAddress(resolvedAddress);
  };

  const redirectToCreateProfile = (options?: {
    message?: string;
    productForBag?: ProductItem;
    productForReview?: ProductItem;
    openBag?: boolean;
  }) => {
    setAuthError("");
    setAuthMode("register");
    setAuthMessage(options?.message || "অর্ডার বা রেটিং দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।");
    setPendingProductAfterAuth(options?.productForBag || null);
    setPendingReviewProductAfterAuth(options?.productForReview || null);
    setOpenCheckoutAfterAuth(Boolean(options?.openBag));
    setFullPageProfileOpen(true);
  };

  const completePendingRedirectAfterAuth = async (user: CustomerProfile) => {
    const productToAdd = pendingProductAfterAuth;
    const productToReview = pendingReviewProductAfterAuth;
    const shouldOpenBag = openCheckoutAfterAuth;
    setPendingProductAfterAuth(null);
    setPendingReviewProductAfterAuth(null);
    setOpenCheckoutAfterAuth(false);

    if (productToAdd && productToAdd.stock > 0 && productToAdd.active) {
      const perms = await checkCustomerPermissions(user.id, user.email, user.phone);
      if (!perms.canOrder) {
        setFullPageProfileOpen(true);
        setAuthError("আপনার অ্যাকাউন্ট থেকে বর্তমানে অর্ডার করার অনুমতি বন্ধ রাখা হয়েছে।");
        return;
      }
      setFullPageProfileOpen(false);
      const sel = selectedVariants[productToAdd.id] || {
        size: productToAdd.sizes?.[0] || "M",
        color: productToAdd.colors?.[0] || "Default",
      };
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.productId === productToAdd.id && i.size === sel.size && i.color === sel.color);
        if (idx > -1) {
          const updated = [...prev];
          updated[idx].quantity += 1;
          return updated;
        }
        return [...prev, { productId: productToAdd.id, name: productToAdd.name, sku: productToAdd.sku, size: sel.size, color: sel.color, quantity: 1, price: productToAdd.price }];
      });
      setOrderSuccess(null);
      setCheckoutOpen(true);
      return;
    }

    if (shouldOpenBag) {
      setFullPageProfileOpen(false);
      setCheckoutOpen(true);
      return;
    }

    if (productToReview) {
      const perms = await checkCustomerPermissions(user.id, user.email, user.phone);
      if (!perms.canReview) {
        setFullPageProfileOpen(true);
        setAuthError("আপনার অ্যাকাউন্ট থেকে রিভিউ বা রেটিং দেওয়ার অনুমতি বন্ধ রাখা হয়েছে।");
        return;
      }
      setFullPageProfileOpen(false);
      setReviewMessage("");
      setReviewModalProduct(productToReview);
      return;
    }

    setFullPageProfileOpen(true);
  };

  useEffect(() => {
    let active = true;
    async function loadStoreData() {
      const nowStamp = Date.now();
      let cachedSession: CustomerProfile | null = null;
      try {
        const localWishlist = localStorage.getItem("ibro_wishlist");
        if (localWishlist && active) setWishlist(JSON.parse(localWishlist));
        const localSession = localStorage.getItem("ibro_active_customer");
        if (localSession) {
          cachedSession = JSON.parse(localSession) as CustomerProfile;
          if (active && cachedSession) syncProfileForm(cachedSession);
        }
      } catch {
        // ignore
      }

      try {
        const [sRes, pRes] = await Promise.all([
          fetch(`/api/settings?t=${nowStamp}`, { cache: "no-store" }).catch(() => null),
          fetch(`/api/products?t=${nowStamp}`, { cache: "no-store" }).catch(() => null),
        ]);

        let mergedSettings: ExtendedStoreSettings = { ...(DEFAULT_SETTINGS as ExtendedStoreSettings) };
        if (sRes && sRes.ok) {
          const sData = await sRes.json();
          if (sData.settings) mergedSettings = { ...mergedSettings, ...sData.settings };
        }
        if (active) {
          setSettings(mergedSettings);
          setDataVersion(nowStamp);
        }

        let publishedProducts: ProductItem[] = [];
        if (pRes && pRes.ok) {
          const pData = await pRes.json();
          if (pData.configured && Array.isArray(pData.products)) {
            publishedProducts = pData.products.filter((item: ProductItem) => Boolean(item.active));
          }
        }
        if (active) setProducts(publishedProducts);

        const supabase = getSupabaseClient();
        if (supabase) {
          const { data: reviewRows, error: revErr } = await supabase
            .from("product_reviews")
            .select("id, product_id, customer_id, rating, comment, created_at, customer_profiles(full_name, email, phone)")
            .order("created_at", { ascending: false });

          if (!revErr && Array.isArray(reviewRows) && active) {
            setReviews(
              reviewRows.map((r: any) => ({
                id: r.id,
                product_id: r.product_id,
                customer_id: r.customer_id,
                customer_name: r.customer_profiles?.full_name || "Customer",
                customer_email: r.customer_profiles?.email || "",
                customer_phone: r.customer_profiles?.phone || "",
                rating: r.rating,
                comment: r.comment || "",
                created_at: r.created_at,
              }))
            );
          }

          if (cachedSession?.id || cachedSession?.email) {
            const { data: freshProfile } = await supabase
              .from("customer_profiles")
              .select("*")
              .eq(cachedSession.id ? "id" : "email", cachedSession.id || cachedSession.email.toLowerCase())
              .maybeSingle();
            if (freshProfile && active) {
              const mergedUser: CustomerProfile = { ...cachedSession, ...(freshProfile as CustomerProfile) };
              syncProfileForm(mergedUser);
              localStorage.setItem("ibro_active_customer", JSON.stringify(mergedUser));
            }
          }
        }
      } finally {
        if (active) setLoadingStore(false);
      }
    }
    loadStoreData();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    async function loadCustomerOrders() {
      if (!currentUser) {
        setCustomerOrders([]);
        return;
      }
      setLoadingOrders(true);
      try {
        const res = await fetch(`/api/orders?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.orders)) {
            setCustomerOrders(
              data.orders.filter(
                (o: any) =>
                  o.phone === currentUser.phone ||
                  (o.customer_email && o.customer_email.toLowerCase() === currentUser.email.toLowerCase()) ||
                  (o.customer_id && o.customer_id === currentUser.id)
              )
            );
          }
        }
      } finally {
        setLoadingOrders(false);
      }
    }
    loadCustomerOrders();
  }, [currentUser, orderSuccess]);

  useEffect(() => {
    const isHeroVideo =
      settings.heroMediaType === "video" ||
      settings.heroMediaType === "3d_video" ||
      /\.(mp4|webm|ogg)(\?|$)/i.test(settings.heroBannerUrl || "");
    setHeroBanner((prev) => ({
      ...prev,
      media_type: isHeroVideo ? "video" : "image",
      media_url: settings.heroBannerUrl || prev.media_url,
      subtitle: settings.heroBadge || prev.subtitle,
      title: `${settings.heroTitleLine1 || ""} ${settings.heroTitleItalic || ""}`.trim() || prev.title,
      description: settings.heroDescription || prev.description,
      is_active: settings.showHeroBanner !== false,
    }));
  }, [settings]);

  const activeProducts = products.filter((p) => Boolean(p.active));
  const shown = activeProducts.filter(
    (p) =>
      (filter === "All" || p.gender === filter || p.category.toLowerCase().includes(filter.toLowerCase())) &&
      (p.name.toLowerCase().includes(search.toLowerCase()) || p.category.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase()))
  );

  const getProductSelection = (p: ProductItem) =>
    selectedVariants[p.id] || { size: p.sizes?.[0] || "M", color: p.colors?.[0] || "Default" };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const next = prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId];
      localStorage.setItem("ibro_wishlist", JSON.stringify(next));
      return next;
    });
  };

  const getProductRatingStats = useMemo(
    () => (productId: string) => {
      const pReviews = reviews.filter((r) => r.product_id === productId);
      if (pReviews.length === 0) return { avg: 0, count: 0, list: [] };
      const sum = pReviews.reduce((acc, item) => acc + Number(item.rating || 5), 0);
      return { avg: Number((sum / pReviews.length).toFixed(1)), count: pReviews.length, list: pReviews };
    },
    [reviews]
  );

  const addToBag = async (p: ProductItem) => {
    if (!p.active || p.stock <= 0) return;
    if (!currentUser) {
      redirectToCreateProfile({ message: "অর্ডার করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।", productForBag: p });
      return;
    }
    const perms = await checkCustomerPermissions(currentUser.id, currentUser.email, currentUser.phone);
    if (!perms.canOrder) {
      setOrderError("আপনার অ্যাকাউন্ট থেকে বর্তমানে অর্ডার করার অনুমতি বন্ধ রাখা হয়েছে।");
      setCheckoutOpen(true);
      return;
    }
    const sel = getProductSelection(p);
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.productId === p.id && item.size === sel.size && item.color === sel.color);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx].quantity += 1;
        return updated;
      }
      return [...prev, { productId: p.id, name: p.name, sku: p.sku, size: sel.size, color: sel.color, quantity: 1, price: p.price }];
    });
    setOrderError("");
    setOrderSuccess(null);
    setCheckoutOpen(true);
  };

  const handleOpenBag = () => {
    if (!currentUser) {
      redirectToCreateProfile({ message: "অর্ডার বা ব্যাগ চেকআউট করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।", openBag: true });
      return;
    }
    setOrderError("");
    setCheckoutOpen(true);
  };

  const handleOpenReviewModal = async (p: ProductItem) => {
    if (!currentUser) {
      redirectToCreateProfile({ message: "রেটিং বা রিভিউ দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।", productForReview: p });
      return;
    }
    const perms = await checkCustomerPermissions(currentUser.id, currentUser.email, currentUser.phone);
    if (!perms.canReview) {
      setAuthError("আপনার অ্যাকাউন্ট থেকে রিভিউ বা রেটিং দেওয়ার অনুমতি বন্ধ রাখা হয়েছে।");
      setFullPageProfileOpen(true);
      return;
    }
    setReviewMessage("");
    setReviewModalProduct(p);
  };

  const updateQty = (index: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      next[index].quantity += delta;
      if (next[index].quantity <= 0) next.splice(index, 1);
      return next;
    });
  };

  const saveCustomerToStore = async (profile: CustomerProfile) => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("customer_profiles").upsert(
        {
          id: profile.id,
          full_name: profile.full_name,
          email: profile.email,
          phone: profile.phone,
          address: profile.address || "",
          role: profile.role || "customer",
          password_text: profile.password_text,
          avatar_url: profile.avatar_url || null,
        },
        { onConflict: "email" }
      );
      if (error) throw new Error(error.message);
    }
    localStorage.setItem("ibro_active_customer", JSON.stringify(profile));
  };

  const handleSendWhatsappOtp = async () => {
    setAuthError("");
    setOtpStatusMsg("");
    if (!hasWhatsappAccount) {
      setAuthError("এই নম্বরে WhatsApp অ্যাকাউন্ট না থাকলে সিস্টেমে গ্রহণ করা হবে না।");
      return;
    }
    if (!regWhatsapp.trim()) {
      setAuthError("প্রথমে বাধ্যতামূলক WhatsApp নম্বর লিখুন।");
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch("/api/whatsapp-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", whatsapp_number: regWhatsapp.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "WhatsApp OTP পাঠানো যায়নি।");
      setOtpToken(data.otpToken || "");
      setOtpSent(true);
      setOtpVerified(false);
      setOtpStatusMsg("আপনার WhatsApp নম্বরে OTP পাঠানো হয়েছে।");
    } catch (err: any) {
      setAuthError(err?.message || "OTP পাঠাতে সমস্যা হয়েছে।");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyWhatsappOtp = async () => {
    setAuthError("");
    setOtpStatusMsg("");
    if (!hasWhatsappAccount || !otpInput.trim()) {
      setAuthError("WhatsApp-এ আসা ৬ ডিজিটের OTP লিখুন।");
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch("/api/whatsapp-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", whatsapp_number: regWhatsapp.trim(), otp_code: otpInput.trim(), otp_token: otpToken }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) throw new Error(data.error || "OTP ভেরিফাই করা যায়নি।");
      setOtpVerified(true);
      setOtpStatusMsg("✓ WhatsApp নম্বর সফলভাবে ভেরিফাই হয়েছে!");
    } catch (err: any) {
      setAuthError(err?.message || "OTP মিলছে না।");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCustomerRegister = async (e: React.FormEvent, finalAddressOverride?: string) => {
    e.preventDefault();
    setAuthError("");
    if (!regName.trim() || !regEmail.trim() || !regPhone.trim() || !regPassword.trim()) {
      setAuthError("নাম, ইমেইল, ফোন নাম্বার এবং পাসওয়ার্ড দিন।");
      return;
    }
    if (!regWhatsapp.trim() || !hasWhatsappAccount) {
      setAuthError("সক্রিয় WhatsApp নম্বর বাধ্যতামূলক।");
      return;
    }
    if (!otpVerified) {
      setAuthError("আগে WhatsApp OTP ভেরিফাই সম্পন্ন করুন।");
      return;
    }
    const newProfile: CustomerProfile = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `cust-${Date.now()}`,
      customer_code: `CUS-${Math.floor(10000 + Math.random() * 89999)}`,
      member_since: "2026",
      full_name: regName.trim(),
      email: regEmail.trim().toLowerCase(),
      phone: regPhone.trim(),
      whatsapp_number: regWhatsapp.trim(),
      whatsapp_verified: true,
      can_order: true,
      can_review: true,
      address: (finalAddressOverride ?? regAddress).trim(),
      role: "customer",
      password_text: regPassword,
      avatar_url: "",
    };
    try {
      await saveCustomerToStore(newProfile);
      syncProfileForm(newProfile);
      setRegName(""); setRegEmail(""); setRegPhone(""); setRegWhatsapp(""); setRegAddress(""); setRegPassword("");
      setOtpInput(""); setOtpToken(""); setOtpSent(false); setOtpVerified(false); setOtpStatusMsg("");
      await completePendingRedirectAfterAuth(newProfile);
    } catch (err: any) {
      setAuthError(err?.message || "প্রোফাইল তৈরি করতে সমস্যা হয়েছে।");
    }
  };

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const idVal = authIdentifier.trim().toLowerCase();
    let matched: CustomerProfile | null = null;
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from("customer_profiles")
        .select("*")
        .or(`email.eq.${idVal},phone.eq.${authIdentifier.trim()}`)
        .eq("password_text", authPassword)
        .maybeSingle();
      if (data) matched = data as CustomerProfile;
    }
    if (!matched) {
      setAuthError("ইমেইল/ফোন নাম্বার অথবা পাসওয়ার্ড সঠিক নয়।");
      return;
    }
    syncProfileForm(matched);
    localStorage.setItem("ibro_active_customer", JSON.stringify(matched));
    setAuthIdentifier(""); setAuthPassword("");
    await completePendingRedirectAfterAuth(matched);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    setUploadingAvatar(true);
    try {
      const finalUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(file);
      });
      const updated = { ...currentUser, avatar_url: finalUrl };
      await saveCustomerToStore(updated);
      syncProfileForm(updated);
      setDataVersion(Date.now());
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const updated: CustomerProfile = {
      ...currentUser,
      full_name: editName.trim() || currentUser.full_name,
      phone: editPhone.trim() || currentUser.phone,
      address: editAddress.trim(),
      password_text: editPassword.trim() || currentUser.password_text,
      avatar_url: editAvatarUrl || currentUser.avatar_url,
    };
    await saveCustomerToStore(updated);
    syncProfileForm(updated);
    setAuthMessage("প্রোফাইল তথ্য সেভ হয়েছে!");
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCustomerOrders([]);
    localStorage.removeItem("ibro_active_customer");
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalProduct || !currentUser) return;
    setReviewMessage("");

    const perms = await checkCustomerPermissions(currentUser.id, currentUser.email, currentUser.phone);
    if (!perms.canReview) {
      setReviewMessage("আপনার অ্যাকাউন্ট থেকে রিভিউ বা রেটিং দেওয়ার অনুমতি বন্ধ রাখা হয়েছে।");
      return;
    }

    const newReview: ProductReview = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `rev-${Date.now()}`,
      product_id: reviewModalProduct.id,
      customer_id: currentUser.id,
      customer_name: currentUser.full_name,
      customer_email: currentUser.email,
      customer_phone: currentUser.phone,
      rating: ratingInput,
      comment: commentInput.trim(),
      created_at: new Date().toISOString(),
    };

    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("product_reviews").insert({
        id: newReview.id,
        product_id: newReview.product_id,
        customer_id: newReview.customer_id,
        rating: newReview.rating,
        comment: newReview.comment,
      });
      if (error) {
        setReviewMessage(`রিভিউ সেভ করতে সমস্যা হয়েছে: ${error.message}`);
        return;
      }
    }

    setReviews((prev) => [newReview, ...prev]);
    setCommentInput("");
    setRatingInput(5);
    setReviewMessage("আপনার রেটিং ও কমেন্ট সফলভাবে যুক্ত হয়েছে!");
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = cart.length === 0 ? 0 : deliveryZone === "inside" ? Number(settings.deliveryFeeInsideDhaka) : Number(settings.deliveryFeeOutsideDhaka);
  const grandTotal = subtotal + deliveryFee;
  const requiredAdvance = Math.min(Number(settings.advancePaymentAmount || 150), grandTotal);

  const getMerchantNumber = () =>
    paymentMethod === "bKash" ? settings.bkashNumber : paymentMethod === "Nagad" ? settings.nagadNumber : settings.rocketNumber;

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError("");
    if (!currentUser) {
      setCheckoutOpen(false);
      redirectToCreateProfile({ message: "অর্ডার সম্পন্ন করার আগে প্রোফাইল তৈরি করুন।", openBag: true });
      return;
    }

    const perms = await checkCustomerPermissions(currentUser.id, currentUser.email, phone.trim() || currentUser.phone);
    if (!perms.canOrder) {
      setOrderError("আপনার অ্যাকাউন্ট থেকে বর্তমানে অর্ডার করার অনুমতি বন্ধ রাখা হয়েছে।");
      return;
    }

    if (cart.length === 0 || !customerName.trim() || !phone.trim() || !address.trim() || !senderNumber.trim() || !transactionId.trim()) {
      setOrderError("সব তথ্য এবং Transaction ID সঠিকভাবে দিন।");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          phone: phone.trim(),
          customer_email: currentUser.email,
          customer_id: currentUser.id,
          delivery_address: address.trim(),
          items: cart,
          subtotal,
          delivery_fee: deliveryFee,
          advance_amount: requiredAdvance,
          total: grandTotal,
          payment_method: paymentMethod,
          sender_number: senderNumber.trim(),
          transaction_id: transactionId.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "অর্ডার সাবমিট করতে সমস্যা হয়েছে।");
      setOrderSuccess({ orderNumber: data.order.order_number, total: grandTotal, advance: requiredAdvance });
      setCart([]);
      setSenderNumber("");
      setTransactionId("");
    } catch (err: any) {
      setOrderError(err?.message || "Order failed");
    } finally {
      setSubmitting(false);
    }
  };

  const totalBagCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cleanWhatsapp = (settings.whatsappNumber || "8801700000000").replace(/[^0-9]/g, "");

  return (
    <main className="min-h-screen bg-[#FCF9F7] text-[#26211F]">
      <header className="sticky top-0 z-30 bg-[#FCF9F7]/95 backdrop-blur border-b border-[#EFE6DF]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#" onClick={(e) => { e.preventDefault(); setFullPageProfileOpen(false); }} className="flex items-center gap-2.5">
            <span className="font-serif text-xl text-[#26211F]">{settings.siteName}</span>
          </a>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => setFullPageProfileOpen((p) => !p)} className="px-3.5 py-1.5 rounded-full border border-[#E5D8CE] bg-white text-xs font-medium cursor-pointer">
              {fullPageProfileOpen ? "Storefront" : currentUser ? currentUser.full_name : "Create Profile"}
            </button>
            <button type="button" onClick={handleOpenBag} className="px-4 py-2 rounded-full bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer">
              Bag ({totalBagCount})
            </button>
          </div>
        </div>
      </header>

      {fullPageProfileOpen ? (
        <FullPageCustomerPortal
          currentUser={currentUser}
          orders={customerOrders}
          loadingOrders={loadingOrders}
          wishlistCount={wishlist.length}
          authMode={authMode}
          setAuthMode={setAuthMode}
          authError={authError}
          setAuthError={setAuthError}
          authMessage={authMessage}
          authIdentifier={authIdentifier}
          setAuthIdentifier={setAuthIdentifier}
          authPassword={authPassword}
          setAuthPassword={setAuthPassword}
          regName={regName}
          setRegName={setRegName}
          regEmail={regEmail}
          setRegEmail={setRegEmail}
          regPhone={regPhone}
          setRegPhone={setRegPhone}
          regWhatsapp={regWhatsapp}
          setRegWhatsapp={setRegWhatsapp}
          hasWhatsappAccount={hasWhatsappAccount}
          setHasWhatsappAccount={setHasWhatsappAccount}
          regDistrict={regDistrict}
          setRegDistrict={setRegDistrict}
          regAddress={regAddress}
          setRegAddress={setRegAddress}
          regPassword={regPassword}
          setRegPassword={setRegPassword}
          otpInput={otpInput}
          setOtpInput={setOtpInput}
          otpSent={otpSent}
          otpVerified={otpVerified}
          setOtpVerified={setOtpVerified}
          otpStatusMsg={otpStatusMsg}
          otpBusy={otpBusy}
          onSendWhatsappOtp={handleSendWhatsappOtp}
          onVerifyWhatsappOtp={handleVerifyWhatsappOtp}
          onRegisterSubmit={handleCustomerRegister}
          onLoginSubmit={handleCustomerLogin}
          onLogout={handleLogout}
          editName={editName}
          setEditName={setEditName}
          editPhone={editPhone}
          setEditPhone={setEditPhone}
          editAddress={editAddress}
          setEditAddress={setEditAddress}
          editPassword={editPassword}
          setEditPassword={setEditPassword}
          editAvatarUrl={editAvatarUrl}
          uploadingAvatar={uploadingAvatar}
          onAvatarUpload={handleAvatarUpload}
          onSaveProfile={handleProfileSave}
          onSelectAddressForCheckout={(addr: string) => { setAddress(addr); setEditAddress(addr); }}
          onBackToStore={() => setFullPageProfileOpen(false)}
        />
      ) : (
        <>
          {heroBanner.is_active && heroBanner.media_url && (
            <section className="relative w-full min-h-[420px] flex items-center overflow-hidden bg-[#EFE6DF]">
              <img src={withCacheBust(heroBanner.media_url, dataVersion)} alt={heroBanner.title || "Hero"} className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#FCF9F7]/95 via-[#FCF9F7]/75 to-transparent" />
              <div className="relative z-10 max-w-7xl mx-auto w-full px-6 md:px-10 py-14">
                <h1 className="font-serif text-4xl md:text-6xl text-[#26211F]">{settings.heroTitleLine1} <i className="italic text-[#9E6B6B]">{settings.heroTitleItalic}</i></h1>
                <a href="#shop" className="mt-6 inline-block px-7 py-3 rounded-full bg-[#9E6B6B] text-white text-sm font-medium">Shop Now →</a>
              </div>
            </section>
          )}

          <section className="max-w-7xl mx-auto px-4 md:px-8 pt-10 pb-2 grid grid-cols-3 sm:grid-cols-6 gap-4 text-center">
            {DEFAULT_CATEGORIES.map((cat) => (
              <button type="button" key={cat.name} onClick={() => setFilter(cat.filterKey)} className="p-3 rounded-2xl bg-white border border-[#EFE6DF] text-xs font-medium cursor-pointer">
                {cat.name}
              </button>
            ))}
          </section>

          <section id="shop" className="max-w-7xl mx-auto px-4 md:px-8 py-10">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
              <div className="flex gap-2">
                {["All", "Women", "Men"].map((x) => (
                  <button type="button" key={x} onClick={() => setFilter(x)} className={`px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer ${filter === x ? "bg-[#9E6B6B] text-white" : "bg-[#F4ECE7] text-[#4B413C]"}`}>
                    {x}
                  </button>
                ))}
              </div>
              <input value={search} onChange={(e) => setSearch(e.target.value)} className="px-4 py-1.5 rounded-full border border-[#DFD1C7] bg-white text-xs w-52" />
            </div>

            {loadingStore ? (
              <p className="text-sm text-[#7E7068]">Loading products...</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {shown.map((p) => {
                  const sel = getProductSelection(p);
                  const ratingInfo = getProductRatingStats(p.id);
                  return (
                    <article key={p.id} className="bg-white rounded-2xl border border-[#EFE6DF] overflow-hidden flex flex-col justify-between">
                      <div>
                        <div className="relative aspect-[3/4] bg-[#F7F2EE]">
                          {p.image_urls?.[0] && <img src={withCacheBust(p.image_urls[0], dataVersion)} alt={p.name} className="w-full h-full object-cover" />}
                          <button type="button" onClick={() => toggleWishlist(p.id)} className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 text-sm cursor-pointer">
                            {wishlist.includes(p.id) ? "❤️" : "🤍"}
                          </button>
                        </div>
                        <div className="p-4">
                          <h3 className="font-serif text-base text-[#26211F]">{p.name}</h3>
                          <b className="text-sm">৳{Number(p.price).toLocaleString("en-BD")}</b>
                          <button type="button" onClick={() => handleOpenReviewModal(p)} className="block mt-1 text-xs text-[#6E6058] cursor-pointer">
                            {ratingInfo.count > 0 ? `★ ${ratingInfo.avg} (${ratingInfo.count})` : "☆☆☆☆☆ Rate & Review"}
                          </button>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {(p.sizes || []).map((sz) => (
                              <button type="button" key={sz} onClick={() => setSelectedVariants((prev) => ({ ...prev, [p.id]: { ...sel, size: sz } }))} className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${sel.size === sz ? "bg-[#26211F] text-white" : "bg-[#FAF6F3]"}`}>
                                {sz}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="px-4 pb-4">
                        <button type="button" disabled={p.stock <= 0} onClick={() => addToBag(p)} className="w-full py-2.5 rounded-full bg-[#F5EAE7] hover:bg-[#9E6B6B] hover:text-white text-xs font-semibold cursor-pointer">
                          {p.stock <= 0 ? "Out of Stock" : "Add to bag +"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {reviewModalProduct && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" onClick={() => setReviewModalProduct(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-lg">{reviewModalProduct.name}</h3>
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button type="button" key={star} onClick={() => setRatingInput(star)} className={`px-3 py-1 rounded text-xs border cursor-pointer ${ratingInput >= star ? "bg-[#FDF3E2] border-[#E7C27D]" : "bg-white"}`}>
                    {star} ★
                  </button>
                ))}
              </div>
              <textarea rows={2} value={commentInput} onChange={(e) => setCommentInput(e.target.value)} className="w-full p-2.5 rounded-lg border border-[#DFD1C7] text-sm" />
              {reviewMessage && <p className="text-xs text-[#9E6B6B] font-medium">{reviewMessage}</p>}
              <button type="submit" className="px-5 py-2 rounded-full bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer">Submit Rating &amp; Comment</button>
            </form>
          </div>
        </div>
      )}

      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex justify-end" onClick={() => setCheckoutOpen(false)}>
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-serif text-xl border-b pb-3">Shopping Bag &amp; Checkout</h2>
            {orderSuccess ? (
              <div className="mt-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2">
                <p className="font-bold text-emerald-800">✅ অর্ডার সফলভাবে জমা হয়েছে! ({orderSuccess.orderNumber})</p>
                <button type="button" onClick={() => { setOrderSuccess(null); setCheckoutOpen(false); setFullPageProfileOpen(true); }} className="px-4 py-2 rounded-full bg-[#26211F] text-white cursor-pointer">
                  View in Profile Dashboard
                </button>
              </div>
            ) : (
              <form onSubmit={handleOrderSubmit} className="mt-4 space-y-3">
                {cart.map((item, idx) => (
                  <div key={`${item.productId}-${item.size}-${item.color}`} className="flex justify-between items-center text-xs border-b pb-2">
                    <span>{item.name} ({item.size})</span>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => updateQty(idx, -1)} className="px-2 border cursor-pointer">-</button>
                      <span>{item.quantity}</span>
                      <button type="button" onClick={() => updateQty(idx, 1)} className="px-2 border cursor-pointer">+</button>
                    </div>
                  </div>
                ))}
                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full p-2 rounded-lg border text-sm" />
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full p-2 rounded-lg border text-sm" />
                <select value={deliveryZone} onChange={(e) => setDeliveryZone(e.target.value as "inside" | "outside")} className="w-full p-2 rounded-lg border text-sm bg-white">
                  <option value="inside">ঢাকার ভিতরে (৳{settings.deliveryFeeInsideDhaka})</option>
                  <option value="outside">ঢাকার বাইরে (৳{settings.deliveryFeeOutsideDhaka})</option>
                </select>
                <textarea required rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full p-2 rounded-lg border text-sm" />
                <div className="p-3 rounded-xl bg-[#FFF9EE] border border-[#F2DCAA] text-xs space-y-2">
                  <div className="flex gap-2">
                    {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                      <button type="button" key={m} onClick={() => setPaymentMethod(m)} className={`px-3 py-1 rounded border cursor-pointer ${paymentMethod === m ? "bg-[#9E6B6B] text-white" : "bg-white"}`}>{m}</button>
                    ))}
                  </div>
                  <div>{paymentMethod}: <strong>{getMerchantNumber()}</strong></div>
                  <input required value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} className="w-full p-2 rounded border bg-white text-sm" />
                  <input required value={transactionId} onChange={(e) => setTransactionId(e.target.value)} className="w-full p-2 rounded border bg-white text-sm" />
                </div>
                {orderError && <p className="text-xs text-red-600 font-medium">{orderError}</p>}
                <button type="submit" disabled={submitting} className="w-full py-3 rounded-full bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer">
                  {submitting ? "অর্ডার প্রসেস হচ্ছে..." : `অগ্রিম ৳${requiredAdvance} পরিশোধ সাপেক্ষে অর্ডার সম্পন্ন করুন`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {!fullPageProfileOpen && (
        <a href={`https://wa.me/${cleanWhatsapp}`} target="_blank" rel="noopener noreferrer" className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-full bg-[#25D366] text-white text-xs font-semibold shadow-lg">
          💬 WhatsApp Support
        </a>
      )}
    </main>
  );
}
