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

interface CustomerProfile {
  id: string;
  customer_code?: string;
  member_since?: string;
  full_name: string;
  email: string;
  phone: string;
  alternative_phone?: string;
  whatsapp_number?: string;
  whatsapp_verified?: boolean;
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
  media_type: "image" | "video";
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
  "Bagerhat",
  "Bandarban",
  "Barguna",
  "Barishal",
  "Bhola",
  "Bogura",
  "Brahmanbaria",
  "Chandpur",
  "Chapainawabganj",
  "Chattogram",
  "Chuadanga",
  "Cox's Bazar",
  "Cumilla",
  "Dhaka",
  "Dinajpur",
  "Faridpur",
  "Feni",
  "Gaibandha",
  "Gazipur",
  "Gopalganj",
  "Habiganj",
  "Jamalpur",
  "Jashore",
  "Jhalokati",
  "Jhenaidah",
  "Joypurhat",
  "Khagrachhari",
  "Khulna",
  "Kishoreganj",
  "Kurigram",
  "Kushtia",
  "Lakshmipur",
  "Lalmonirhat",
  "Madaripur",
  "Magura",
  "Manikganj",
  "Meherpur",
  "Moulvibazar",
  "Munshiganj",
  "Mymensingh",
  "Naogaon",
  "Narail",
  "Narayanganj",
  "Narsingdi",
  "Natore",
  "Netrokona",
  "Nilphamari",
  "Noakhali",
  "Pabna",
  "Panchagarh",
  "Patuakhali",
  "Pirojpur",
  "Rajbari",
  "Rajshahi",
  "Rangamati",
  "Rangpur",
  "Satkhira",
  "Shariatpur",
  "Sherpur",
  "Sirajganj",
  "Sunamganj",
  "Sylhet",
  "Tangail",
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

function classifyOrder(rawStatus?: string): {
  category: OrderCategoryKey;
  badgeLabel: string;
  stepIndex: number;
  isFinalException?: "Returned" | "Cancelled";
} {
  const s = String(rawStatus || "Order Placed")
    .toLowerCase()
    .trim();

  if (s.includes("cancel")) {
    return {
      category: "cancelled",
      badgeLabel: "Cancelled",
      stepIndex: 1,
      isFinalException: "Cancelled",
    };
  }
  if (s.includes("partial")) {
    return {
      category: "partial",
      badgeLabel: "Partial Delivery",
      stepIndex: 5,
    };
  }
  if (s.includes("return")) {
    return {
      category: "returned",
      badgeLabel: "Returned",
      stepIndex: 4,
      isFinalException: "Returned",
    };
  }
  if (s.includes("deliver") && !s.includes("out")) {
    return {
      category: "delivered",
      badgeLabel: "Delivered",
      stepIndex: 5,
    };
  }
  if (s.includes("out for delivery") || s.includes("out_for_delivery")) {
    return {
      category: "in_transit",
      badgeLabel: "Out for Delivery",
      stepIndex: 4,
    };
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
      badgeLabel:
        s.includes("courier") || s.includes("booked")
          ? "Courier Assigned"
          : "In Transit",
      stepIndex: s.includes("courier") || s.includes("booked") ? 2 : 3,
    };
  }
  if (s.includes("process") || s.includes("confirm") || s.includes("pack")) {
    return {
      category: "in_transit",
      badgeLabel: "Processing",
      stepIndex: 1,
    };
  }

  return {
    category: "in_transit",
    badgeLabel: rawStatus || "Order Placed",
    stepIndex: 0,
  };
}

function formatShortDate(rawDate?: string): string {
  if (!rawDate) return "17 Dec 2026";
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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
  regAltPhone,
  setRegAltPhone,
  regWhatsapp,
  setRegWhatsapp,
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
}: {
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
  regAltPhone: string;
  setRegAltPhone: (v: string) => void;
  regWhatsapp: string;
  setRegWhatsapp: (v: string) => void;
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
  onRegisterSubmit: (e: React.FormEvent, finalAddress?: string) => void;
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
}) {
  const [activeTab, setActiveTab] = useState<ProfileWorkspaceTab>("dashboard");
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [selectedOrderFilter, setSelectedOrderFilter] = useState<
    "all" | OrderCategoryKey
  >("all");
  const [selectedTrackingOrderId, setSelectedTrackingOrderId] =
    useState<string>("");
  const [copiedTracking, setCopiedTracking] = useState(false);

  const [addresses, setAddresses] = useState<DeliveryAddressItem[]>([]);
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrRecipient, setAddrRecipient] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrDistrict, setAddrDistrict] = useState("Dhaka");
  const [addrThana, setAddrThana] = useState("");
  const [addrFull, setAddrFull] = useState("");
  const [addrNotice, setAddrNotice] = useState("");

  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>(
    []
  );

  useEffect(() => {
    if (!currentUser) return;
    setAddrRecipient(currentUser.full_name || "");
    setAddrPhone(currentUser.phone || "");

    const addrKey = `ibro_addresses_${currentUser.id}`;
    const notifKey = `ibro_notifications_${currentUser.id}`;

    try {
      const localAddr = JSON.parse(localStorage.getItem(addrKey) || "[]");
      if (Array.isArray(localAddr)) setAddresses(localAddr);
    } catch {
      // ignore
    }

    try {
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

  const stats = useMemo(() => {
    let delivered = 0;
    let cancelled = 0;
    let returned = 0;
    let inTransit = 0;
    let partial = 0;

    for (const ord of orders) {
      const raw =
        ord.order_status || ord.status || ord.courier_status || "Order Placed";
      const cls = classifyOrder(raw);
      if (cls.category === "delivered") delivered += 1;
      else if (cls.category === "cancelled") cancelled += 1;
      else if (cls.category === "returned") returned += 1;
      else if (cls.category === "partial") partial += 1;
      else inTransit += 1;
    }

    const finalized = delivered + cancelled;
    const successRate =
      finalized > 0 ? Math.round((delivered / finalized) * 100) : 0;
    const cancelRate =
      finalized > 0 ? Math.round((cancelled / finalized) * 100) : 0;

    return {
      total: orders.length,
      delivered,
      cancelled,
      returned,
      inTransit,
      partial,
      finalized,
      successRate,
      cancelRate,
    };
  }, [orders]);

  const historyOrders = useMemo(() => {
    return orders.filter((ord) => {
      const raw =
        ord.order_status || ord.status || ord.courier_status || "Order Placed";
      const cat = classifyOrder(raw).category;
      return (
        cat === "delivered" || cat === "returned" || cat === "cancelled"
      );
    });
  }, [orders]);

  const filteredMyOrders = useMemo(() => {
    if (selectedOrderFilter === "all" || selectedOrderFilter === "total") {
      return orders;
    }
    return orders.filter((ord) => {
      const raw =
        ord.order_status || ord.status || ord.courier_status || "Order Placed";
      return classifyOrder(raw).category === selectedOrderFilter;
    });
  }, [orders, selectedOrderFilter]);

  const activeTrackedOrder = useMemo(() => {
    if (orders.length === 0) return null;
    if (selectedTrackingOrderId) {
      const found = orders.find(
        (o) => String(o.id || o.order_number) === selectedTrackingOrderId
      );
      if (found) return found;
    }
    return orders[0];
  }, [orders, selectedTrackingOrderId]);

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
      upazila_thana: addrThana.trim() || "",
      full_address: addrFull.trim(),
      is_default: addresses.length === 0,
    };

    const next = [item, ...addresses];
    setAddresses(next);
    localStorage.setItem(
      `ibro_addresses_${currentUser.id}`,
      JSON.stringify(next)
    );

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("customer_addresses").insert(item);
    }

    const joined = [item.full_address, item.upazila_thana, item.district]
      .filter(Boolean)
      .join(", ");
    onSelectAddressForCheckout(joined);
    setAddrThana("");
    setAddrFull("");
    setAddrNotice("নতুন ঠিকানা সংরক্ষণ করা হয়েছে।");
  };

  const handleSetDefaultAddress = async (target: DeliveryAddressItem) => {
    if (!currentUser) return;
    const next = addresses.map((a) => ({
      ...a,
      is_default: a.id === target.id,
    }));
    setAddresses(next);
    localStorage.setItem(
      `ibro_addresses_${currentUser.id}`,
      JSON.stringify(next)
    );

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

    const joined = [target.full_address, target.upazila_thana, target.district]
      .filter(Boolean)
      .join(", ");
    onSelectAddressForCheckout(joined);
  };

  const handleMarkNotifRead = async (id: string) => {
    if (!currentUser) return;
    const next = notifications.map((n) =>
      n.id === id ? { ...n, is_read: true } : n
    );
    setNotifications(next);
    localStorage.setItem(
      `ibro_notifications_${currentUser.id}`,
      JSON.stringify(next)
    );
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", id);
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px 14px",
    borderRadius: "10px",
    backgroundColor: "#0B0E17",
    border: "1px solid #2A3142",
    color: "#FFFFFF",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "12px",
    fontWeight: 600,
    color: "#CBD5E1",
    marginBottom: "6px",
  };

  return (
    <section
      style={{
        minHeight: "calc(100vh - 64px)",
        width: "100%",
        backgroundColor: "#090B10",
        color: "#F1F5F9",
        padding: "28px 16px",
        boxSizing: "border-box",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      <div style={{ maxWidth: "1120px", margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            borderBottom: "1px solid #1E2535",
            paddingBottom: "16px",
            marginBottom: "24px",
          }}
        >
          <div>
            <p
              style={{
                fontSize: "11px",
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: "#94A3B8",
                margin: 0,
              }}
            >
              IBRO FASHION HOUSE · CUSTOMER WORKSPACE
            </p>
            <h1
              style={{
                fontSize: "24px",
                fontWeight: 700,
                color: "#FFFFFF",
                margin: "4px 0 0 0",
              }}
            >
              {currentUser
                ? "Customer Profile & Parcel Hub"
                : "Customer Registration & Account"}
            </h1>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              type="button"
              onClick={onBackToStore}
              style={{
                padding: "9px 16px",
                borderRadius: "10px",
                backgroundColor: "#1A2030",
                border: "1px solid #2E374D",
                color: "#FFFFFF",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              ← Back to Storefront
            </button>
            {currentUser && (
              <button
                type="button"
                onClick={onLogout}
                style={{
                  padding: "9px 16px",
                  borderRadius: "10px",
                  backgroundColor: "rgba(244,63,94,0.15)",
                  border: "1px solid rgba(244,63,94,0.4)",
                  color: "#FDA4AF",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Logout
              </button>
            )}
          </div>
        </div>

        {!currentUser ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: "24px",
              alignItems: "start",
            }}
          >
            <div
              style={{
                backgroundColor: "#111622",
                border: "1px solid #1E2535",
                borderRadius: "20px",
                padding: "28px",
              }}
            >
              <span
                style={{
                  display: "inline-block",
                  padding: "6px 12px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(16,185,129,0.14)",
                  border: "1px solid rgba(16,185,129,0.35)",
                  color: "#34D399",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                ✦ Full-Screen Customer Portal
              </span>

              <h2
                style={{
                  fontSize: "26px",
                  fontWeight: 700,
                  color: "#FFFFFF",
                  lineHeight: 1.35,
                  margin: "18px 0 12px 0",
                }}
              >
                আপনার অর্ডার, লাইভ পার্সেল ট্র্যাকিং ও ঠিকানা এক জায়গায়
              </h2>
              <p
                style={{
                  fontSize: "14px",
                  color: "#94A3B8",
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                প্রোফাইল তৈরি বা লগইন করলে পুরো স্ক্রিনজুড়ে ড্যাশবোর্ড, ডেলিভারি
                পারফরম্যান্স, কুরিয়ার ট্র্যাকিং ও অর্ডার হিস্ট্রি দেখতে পারবেন।
              </p>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "12px",
                  marginTop: "22px",
                }}
              >
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "14px",
                    backgroundColor: "#0B0E17",
                    border: "1px solid #1E2535",
                  }}
                >
                  <strong
                    style={{
                      display: "block",
                      color: "#FFFFFF",
                      fontSize: "14px",
                      marginBottom: "4px",
                    }}
                  >
                    6 Status Counters
                  </strong>
                  <span style={{ color: "#94A3B8", fontSize: "12px" }}>
                    Total, Delivered, Returned &amp; more
                  </span>
                </div>
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "14px",
                    backgroundColor: "#0B0E17",
                    border: "1px solid #1E2535",
                  }}
                >
                  <strong
                    style={{
                      display: "block",
                      color: "#FFFFFF",
                      fontSize: "14px",
                      marginBottom: "4px",
                    }}
                  >
                    Live Parcel Track
                  </strong>
                  <span style={{ color: "#94A3B8", fontSize: "12px" }}>
                    Steadfast / Pathao ID &amp; steps
                  </span>
                </div>
              </div>
            </div>

            <div
              style={{
                backgroundColor: "#111622",
                border: "1px solid #1E2535",
                borderRadius: "20px",
                padding: "28px",
              }}
            >
              {authMessage && (
                <div
                  style={{
                    marginBottom: "16px",
                    padding: "12px 14px",
                    borderRadius: "12px",
                    backgroundColor: "rgba(245,158,11,0.14)",
                    border: "1px solid rgba(245,158,11,0.35)",
                    color: "#FCD34D",
                    fontSize: "13px",
                  }}
                >
                  {authMessage}
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "6px",
                  padding: "5px",
                  borderRadius: "12px",
                  backgroundColor: "#0B0E17",
                  border: "1px solid #1E2535",
                  marginBottom: "22px",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAuthError("");
                    setAuthMode("register");
                  }}
                  style={{
                    padding: "10px",
                    borderRadius: "9px",
                    border: "none",
                    backgroundColor:
                      authMode === "register" ? "#FFFFFF" : "transparent",
                    color: authMode === "register" ? "#0F172A" : "#94A3B8",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Create Customer Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError("");
                    setAuthMode("login");
                  }}
                  style={{
                    padding: "10px",
                    borderRadius: "9px",
                    border: "none",
                    backgroundColor:
                      authMode === "login" ? "#FFFFFF" : "transparent",
                    color: authMode === "login" ? "#0F172A" : "#94A3B8",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Login to Account
                </button>
              </div>

              {authMode === "register" ? (
                <form
                  onSubmit={(e) => {
                    const combined = regAddress.trim().includes(regDistrict)
                      ? regAddress.trim()
                      : `${regAddress.trim()}${
                          regAddress.trim() ? ", " : ""
                        }${regDistrict}`;
                    onRegisterSubmit(e, combined);
                  }}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "15px",
                  }}
                >
                  <div>
                    <label style={labelStyle}>পূর্ণ নাম *</label>
                    <input
                      required
                      type="text"
                      placeholder="আপনার পূর্ণ নাম লিখুন"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(175px, 1fr))",
                      gap: "14px",
                    }}
                  >
                    <div>
                      <label style={labelStyle}>মোবাইল নম্বর *</label>
                      <input
                        required
                        type="tel"
                        placeholder="01XXXXXXXXX"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>
                        Alternative Number (ঐচ্ছিক)
                      </label>
                      <input
                        type="tel"
                        placeholder="বিকল্প মোবাইল নম্বর"
                        value={regAltPhone}
                        onChange={(e) => setRegAltPhone(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "14px",
                      backgroundColor: "#0B0E17",
                      border: otpVerified
                        ? "1px solid rgba(16,185,129,0.5)"
                        : "1px solid #2A3142",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <label style={{ ...labelStyle, marginBottom: 0 }}>
                        WhatsApp নম্বর *{" "}
                        <span style={{ color: "#F87171", fontWeight: 700 }}>
                          (WhatsApp নম্বর বাধ্যতামূলক)
                        </span>
                      </label>

                      {regPhone && !regWhatsapp && (
                        <button
                          type="button"
                          onClick={() => {
                            setRegWhatsapp(regPhone);
                            setOtpVerified(false);
                          }}
                          style={{
                            padding: "4px 10px",
                            borderRadius: "8px",
                            border: "1px solid #2E374D",
                            backgroundColor: "#151B2B",
                            color: "#CBD5E1",
                            fontSize: "11px",
                            cursor: "pointer",
                          }}
                        >
                          একই নম্বর ব্যবহার করুন
                        </button>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <input
                        required
                        type="tel"
                        placeholder="WhatsApp নম্বর বাধ্যতামূলক (01XXXXXXXXX)"
                        value={regWhatsapp}
                        onChange={(e) => {
                          setRegWhatsapp(e.target.value);
                          setOtpVerified(false);
                        }}
                        style={{ ...inputStyle, flex: "1 1 190px" }}
                      />
                      <button
                        type="button"
                        disabled={otpBusy || otpVerified}
                        onClick={onSendWhatsappOtp}
                        style={{
                          padding: "0 16px",
                          height: "42px",
                          borderRadius: "10px",
                          border: "none",
                          backgroundColor: otpVerified ? "#10B981" : "#0EA5E9",
                          color: "#090B10",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: otpVerified ? "default" : "pointer",
                        }}
                      >
                        {otpVerified
                          ? "✓ Verified"
                          : otpBusy
                          ? "Sending..."
                          : "Send OTP"}
                      </button>
                    </div>

                    {otpSent && !otpVerified && (
                      <div
                        style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}
                      >
                        <input
                          type="text"
                          maxLength={6}
                          placeholder="WhatsApp-এ আসা ৬ ডিজিটের OTP লিখুন"
                          value={otpInput}
                          onChange={(e) =>
                            setOtpInput(e.target.value.replace(/[^0-9]/g, ""))
                          }
                          style={{ ...inputStyle, flex: "1 1 160px" }}
                        />
                        <button
                          type="button"
                          disabled={otpBusy}
                          onClick={onVerifyWhatsappOtp}
                          style={{
                            padding: "0 16px",
                            height: "42px",
                            borderRadius: "10px",
                            border: "none",
                            backgroundColor: "#22C55E",
                            color: "#090B10",
                            fontSize: "12px",
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          {otpBusy ? "Verifying..." : "Verify OTP"}
                        </button>
                      </div>
                    )}

                    {otpStatusMsg && (
                      <p
                        style={{
                          margin: 0,
                          fontSize: "12px",
                          color: otpVerified ? "#34D399" : "#FCD34D",
                          fontWeight: 600,
                        }}
                      >
                        {otpStatusMsg}
                      </p>
                    )}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(175px, 1fr))",
                      gap: "14px",
                    }}
                  >
                    <div>
                      <label style={labelStyle}>ইমেইল ঠিকানা *</label>
                      <input
                        required
                        type="email"
                        placeholder="example@gmail.com"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>পাসওয়ার্ড *</label>
                      <div style={{ position: "relative" }}>
                        <input
                          required
                          type={showRegPassword ? "text" : "password"}
                          placeholder="অন্তত ৪ অক্ষর"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          style={{ ...inputStyle, paddingRight: "42px" }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((prev) => !prev)}
                          style={{
                            position: "absolute",
                            right: "10px",
                            top: "50%",
                            transform: "translateY(-50%)",
                            background: "transparent",
                            border: "none",
                            color: "#94A3B8",
                            cursor: "pointer",
                            fontSize: "15px",
                          }}
                          title={
                            showRegPassword ? "Hide Password" : "Show Password"
                          }
                        >
                          {showRegPassword ? "🙈" : "👁️"}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label style={labelStyle}>
                      জেলা নির্বাচন করুন (৬৪ জেলা) *
                    </label>
                    <select
                      value={regDistrict}
                      onChange={(e) => setRegDistrict(e.target.value)}
                      style={inputStyle}
                    >
                      {BANGLADESH_64_DISTRICTS.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>
                      বিস্তারিত ডেলিভারি ঠিকানা (থানা/এলাকা)
                    </label>
                    <input
                      type="text"
                      placeholder="যেমন: মাতুয়াইল, যাত্রাবাড়ী, বাসা/রোড নম্বর"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  {authError && (
                    <p
                      style={{
                        fontSize: "13px",
                        color: "#FDA4AF",
                        backgroundColor: "rgba(244,63,94,0.14)",
                        border: "1px solid rgba(244,63,94,0.35)",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        margin: 0,
                      }}
                    >
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    style={{
                      width: "100%",
                      padding: "13px",
                      borderRadius: "12px",
                      border: "none",
                      backgroundColor: "#0EA5E9",
                      color: "#090B10",
                      fontSize: "13px",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                      marginTop: "4px",
                    }}
                  >
                    Create Profile &amp; Open Dashboard
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={onLoginSubmit}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "16px",
                  }}
                >
                  <div>
                    <label style={labelStyle}>
                      Email, Phone বা WhatsApp Number
                    </label>
                    <input
                      required
                      type="text"
                      placeholder="example@gmail.com অথবা 01XXXXXXXXX"
                      value={authIdentifier}
                      onChange={(e) => setAuthIdentifier(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Password</label>
                    <div style={{ position: "relative" }}>
                      <input
                        required
                        type={showLoginPassword ? "text" : "password"}
                        placeholder="আপনার পাসওয়ার্ড লিখুন"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        style={{ ...inputStyle, paddingRight: "42px" }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        style={{
                          position: "absolute",
                          right: "10px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          background: "transparent",
                          border: "none",
                          color: "#94A3B8",
                          cursor: "pointer",
                          fontSize: "15px",
                        }}
                      >
                        {showLoginPassword ? "🙈" : "👁️"}
                      </button>
                    </div>
                  </div>

                  {authError && (
                    <p
                      style={{
                        fontSize: "13px",
                        color: "#FDA4AF",
                        backgroundColor: "rgba(244,63,94,0.14)",
                        border: "1px solid rgba(244,63,94,0.35)",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        margin: 0,
                      }}
                    >
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    style={{
                      width: "100%",
                      padding: "13px",
                      borderRadius: "12px",
                      border: "none",
                      backgroundColor: "#0EA5E9",
                      color: "#090B10",
                      fontSize: "13px",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                      marginTop: "4px",
                    }}
                  >
                    Login to Dashboard
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div
              style={{
                backgroundColor: "#111622",
                border: "1px solid #1E2535",
                borderRadius: "20px",
                padding: "24px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "center", gap: "16px" }}
                >
                  {editAvatarUrl || currentUser.avatar_url ? (
                    <img
                      src={editAvatarUrl || currentUser.avatar_url || ""}
                      alt={currentUser.full_name}
                      style={{
                        width: "64px",
                        height: "64px",
                        borderRadius: "999px",
                        objectFit: "cover",
                        border: "1px solid #334155",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "64px",
                        height: "64px",
                        borderRadius: "999px",
                        backgroundColor: "#E2E8F0",
                        color: "#0F172A",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "24px",
                        fontWeight: 700,
                      }}
                    >
                      {(currentUser.full_name || "I").slice(0, 1).toUpperCase()}
                    </div>
                  )}

                  <div>
                    <h2
                      style={{
                        margin: 0,
                        fontSize: "22px",
                        fontWeight: 700,
                        color: "#FFFFFF",
                      }}
                    >
                      {currentUser.full_name}
                    </h2>
                    <p
                      style={{
                        margin: "3px 0 0 0",
                        fontSize: "13px",
                        color: "#CBD5E1",
                      }}
                    >
                      {currentUser.phone}
                      {currentUser.alternative_phone
                        ? ` · Alt: ${currentUser.alternative_phone}`
                        : ""}
                    </p>
                    <p
                      style={{
                        margin: "2px 0 0 0",
                        fontSize: "13px",
                        color: "#94A3B8",
                      }}
                    >
                      {currentUser.email}
                      {currentUser.whatsapp_number
                        ? ` · WhatsApp: ${currentUser.whatsapp_number}`
                        : ""}
                    </p>
                    <span
                      style={{
                        display: "inline-block",
                        marginTop: "6px",
                        fontSize: "12px",
                        color: "#34D399",
                        fontWeight: 600,
                      }}
                    >
                      ✓ Verified Customer
                      {currentUser.whatsapp_verified ? " & WhatsApp" : ""}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEditingProfile((prev) => !prev)}
                  style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "999px",
                    backgroundColor: "#182032",
                    border: "1px solid #2E374D",
                    color: "#E2E8F0",
                    cursor: "pointer",
                    fontSize: "16px",
                  }}
                  title="Edit Profile"
                >
                  ✎
                </button>
              </div>

              <div
                style={{
                  marginTop: "18px",
                  paddingTop: "14px",
                  borderTop: "1px solid #1E2535",
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: "10px",
                  fontSize: "12px",
                  color: "#94A3B8",
                }}
              >
                <span>
                  CUSTOMER ID:{" "}
                  <strong style={{ color: "#E2E8F0" }}>
                    {currentUser.customer_code ||
                      `CUS-${String(currentUser.id).slice(-5).toUpperCase()}`}
                  </strong>
                </span>
                <span>
                  Member since{" "}
                  <strong style={{ color: "#E2E8F0" }}>
                    {currentUser.member_since || "2026"}
                  </strong>
                </span>
              </div>

              {isEditingProfile && (
                <form
                  onSubmit={onSaveProfile}
                  style={{
                    marginTop: "18px",
                    paddingTop: "18px",
                    borderTop: "1px solid #1E2535",
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div>
                    <label style={labelStyle}>Full Name</label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Phone</label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Address</label>
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Password</label>
                    <input
                      type="text"
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div
                    style={{
                      gridColumn: "1 / -1",
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                      marginTop: "4px",
                    }}
                  >
                    <label
                      style={{
                        padding: "8px 14px",
                        borderRadius: "10px",
                        backgroundColor: "#1A2030",
                        border: "1px solid #2E374D",
                        color: "#FFFFFF",
                        fontSize: "12px",
                        cursor: "pointer",
                      }}
                    >
                      {uploadingAvatar ? "Uploading..." : "Change Avatar"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={onAvatarUpload}
                        style={{ display: "none" }}
                      />
                    </label>
                    <button
                      type="submit"
                      style={{
                        padding: "9px 20px",
                        borderRadius: "10px",
                        border: "none",
                        backgroundColor: "#0EA5E9",
                        color: "#090B10",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Save Profile
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div
              style={{
                backgroundColor: "#141824",
                border: "1px solid #1E2535",
                borderRadius: "16px",
                padding: "8px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
                gap: "6px",
              }}
            >
              {(
                [
                  { key: "dashboard", label: "Dashboard", icon: "⊞" },
                  { key: "orders", label: "My Orders", icon: "◫" },
                  { key: "tracking", label: "Tracking", icon: "🚚" },
                  { key: "history", label: "History", icon: "↺" },
                  { key: "addresses", label: "Addresses", icon: "📍" },
                  {
                    key: "alerts",
                    label:
                      unreadCount > 0 ? `Alerts (${unreadCount})` : "Alerts",
                    icon: "🔔",
                  },
                ] as const
              ).map((t) => {
                const active = activeTab === t.key;
                return (
                  <button
                    type="button"
                    key={t.key}
                    onClick={() => setActiveTab(t.key)}
                    style={{
                      padding: "10px 8px",
                      borderRadius: "12px",
                      border: active
                        ? "1px solid #334155"
                        : "1px solid transparent",
                      backgroundColor: active ? "#090B10" : "transparent",
                      color: active ? "#FFFFFF" : "#94A3B8",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <span>{t.icon}</span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTab === "dashboard" && (
              <div
                style={{
                  backgroundColor: "#0D1017",
                  border: "1px solid #1E2535",
                  borderRadius: "20px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "22px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "12px",
                  }}
                >
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: "20px",
                        fontWeight: 700,
                        color: "#FFFFFF",
                      }}
                    >
                      My Dashboard
                    </h3>
                    <p
                      style={{
                        margin: "4px 0 0 0",
                        fontSize: "12px",
                        color: "#94A3B8",
                      }}
                    >
                      Your shopping &amp; delivery overview · Saved Items:{" "}
                      {wishlistCount}
                    </p>
                  </div>
                  <span
                    style={{
                      padding: "5px 12px",
                      borderRadius: "999px",
                      backgroundColor: "rgba(16,185,129,0.14)",
                      border: "1px solid rgba(16,185,129,0.35)",
                      color: "#34D399",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    Active Account
                  </span>
                </div>

                <div>
                  <h4
                    style={{
                      margin: "0 0 12px 0",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#CBD5E1",
                    }}
                  >
                    Order Statistics
                  </h4>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: "14px",
                    }}
                  >
                    {(
                      [
                        {
                          key: "total",
                          label: "Total Orders",
                          value: stats.total,
                          icon: "🛍️",
                        },
                        {
                          key: "delivered",
                          label: "Delivered",
                          value: stats.delivered,
                          icon: "📦",
                        },
                        {
                          key: "cancelled",
                          label: "Cancelled",
                          value: stats.cancelled,
                          icon: "✕",
                        },
                        {
                          key: "returned",
                          label: "Returned",
                          value: stats.returned,
                          icon: "↩",
                        },
                        {
                          key: "in_transit",
                          label: "In Transit",
                          value: stats.inTransit,
                          icon: "🚚",
                        },
                        {
                          key: "partial",
                          label: "Partial Delivery",
                          value: stats.partial,
                          icon: "◰",
                        },
                      ] as const
                    ).map((card) => (
                      <button
                        type="button"
                        key={card.key}
                        onClick={() => {
                          setSelectedOrderFilter(
                            card.key === "total" ? "all" : card.key
                          );
                          setActiveTab("orders");
                        }}
                        style={{
                          backgroundColor: "#121622",
                          border: "1px solid #1E2535",
                          borderRadius: "16px",
                          padding: "16px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div>
                          <span
                            style={{
                              display: "block",
                              fontSize: "14px",
                              marginBottom: "8px",
                            }}
                          >
                            {card.icon}
                          </span>
                          <span
                            style={{
                              fontSize: "13px",
                              color: "#CBD5E1",
                              fontWeight: 500,
                            }}
                          >
                            {card.label}
                          </span>
                        </div>
                        <strong
                          style={{
                            fontSize: "22px",
                            fontWeight: 800,
                            color: "#FFFFFF",
                          }}
                        >
                          {card.value}
                        </strong>
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: "#121622",
                    border: "1px solid #1E2535",
                    borderRadius: "16px",
                    padding: "20px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "14px",
                  }}
                >
                  <h4
                    style={{
                      margin: 0,
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                    }}
                  >
                    Delivery Performance
                  </h4>

                  <div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "12px",
                        marginBottom: "6px",
                      }}
                    >
                      <span style={{ color: "#E2E8F0" }}>
                        Successful Delivery
                      </span>
                      <strong style={{ color: "#FFFFFF" }}>
                        {stats.successRate}%
                      </strong>
                    </div>
                    <div
                      style={{
                        height: "8px",
                        borderRadius: "999px",
                        backgroundColor: "#1E2535",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${stats.successRate}%`,
                          height: "100%",
                          backgroundColor: "#10B981",
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "12px",
                        marginBottom: "6px",
                      }}
                    >
                      <span style={{ color: "#E2E8F0" }}>Cancelled</span>
                      <strong style={{ color: "#FFFFFF" }}>
                        {stats.cancelRate}%
                      </strong>
                    </div>
                    <div
                      style={{
                        height: "8px",
                        borderRadius: "999px",
                        backgroundColor: "#1E2535",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${stats.cancelRate}%`,
                          height: "100%",
                          backgroundColor: "#F59E0B",
                        }}
                      />
                    </div>
                  </div>

                  <p style={{ margin: 0, fontSize: "11px", color: "#94A3B8" }}>
                    Calculation: {stats.delivered} delivered and{" "}
                    {stats.cancelled} cancelled out of {stats.finalized}{" "}
                    finalized orders. Returned and partial deliveries are
                    separately classified.
                  </p>
                </div>

                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "12px",
                    }}
                  >
                    <h4
                      style={{
                        margin: 0,
                        fontSize: "14px",
                        fontWeight: 700,
                        color: "#FFFFFF",
                      }}
                    >
                      Recent Parcels
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveTab("orders")}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#CBD5E1",
                        fontSize: "12px",
                        cursor: "pointer",
                      }}
                    >
                      View All →
                    </button>
                  </div>

                  {loadingOrders ? (
                    <p style={{ fontSize: "12px", color: "#94A3B8" }}>
                      Loading recent parcels...
                    </p>
                  ) : orders.length === 0 ? (
                    <div
                      style={{
                        backgroundColor: "#121622",
                        border: "1px solid #1E2535",
                        borderRadius: "16px",
                        padding: "24px",
                        textAlign: "center",
                        fontSize: "12px",
                        color: "#94A3B8",
                      }}
                    >
                      এখনো কোনো অর্ডার নেই। শপ থেকে পছন্দের পণ্য অর্ডার করুন।
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      }}
                    >
                      {orders.slice(0, 3).map((ord) => {
                        const ordId = String(ord.id || ord.order_number);
                        const raw =
                          ord.order_status ||
                          ord.status ||
                          ord.courier_status ||
                          "Order Placed";
                        const cls = classifyOrder(raw);
                        return (
                          <div
                            key={ordId}
                            style={{
                              backgroundColor: "#121622",
                              border: "1px solid #1E2535",
                              borderRadius: "16px",
                              padding: "16px",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <strong
                                style={{ color: "#FFFFFF", fontSize: "14px" }}
                              >
                                {ord.order_number}
                              </strong>
                              <span
                                style={{
                                  padding: "3px 10px",
                                  borderRadius: "999px",
                                  backgroundColor: "rgba(14,165,233,0.18)",
                                  border: "1px solid rgba(14,165,233,0.35)",
                                  color: "#7DD3FC",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                }}
                              >
                                {cls.badgeLabel}
                              </span>
                            </div>
                            <div
                              style={{
                                color: "#E2E8F0",
                                fontSize: "14px",
                                fontWeight: 500,
                                marginTop: "6px",
                              }}
                            >
                              {getOrderPrimaryTitle(ord)}
                            </div>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginTop: "8px",
                                fontSize: "12px",
                                color: "#94A3B8",
                              }}
                            >
                              <span>{formatShortDate(ord.created_at)}</span>
                              <strong
                                style={{ color: "#FFFFFF", fontSize: "14px" }}
                              >
                                ৳{Number(ord.total || 0).toLocaleString("en-BD")}
                              </strong>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "flex-end",
                                marginTop: "6px",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTrackingOrderId(ordId);
                                  setActiveTab("tracking");
                                }}
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  color: "#CBD5E1",
                                  fontSize: "12px",
                                  cursor: "pointer",
                                }}
                              >
                                Track Parcel &gt;
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "orders" && (
              <div
                style={{
                  backgroundColor: "#0D1017",
                  border: "1px solid #1E2535",
                  borderRadius: "20px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: "20px",
                        fontWeight: 700,
                        color: "#FFFFFF",
                      }}
                    >
                      My Orders
                    </h3>
                    <p
                      style={{
                        margin: "4px 0 0 0",
                        fontSize: "12px",
                        color: "#94A3B8",
                      }}
                    >
                      অর্ডার নম্বর, পণ্য, মূল্য, তারিখ ও স্ট্যাটাস তালিকা
                    </p>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {(
                      [
                        { key: "all", label: "All" },
                        { key: "in_transit", label: "In Transit" },
                        { key: "delivered", label: "Delivered" },
                        { key: "returned", label: "Returned" },
                        { key: "cancelled", label: "Cancelled" },
                        { key: "partial", label: "Partial" },
                      ] as const
                    ).map((f) => (
                      <button
                        type="button"
                        key={f.key}
                        onClick={() => setSelectedOrderFilter(f.key)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "999px",
                          border: "none",
                          backgroundColor:
                            selectedOrderFilter === f.key
                              ? "#FFFFFF"
                              : "#161C2B",
                          color:
                            selectedOrderFilter === f.key
                              ? "#090B10"
                              : "#CBD5E1",
                          fontSize: "12px",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredMyOrders.length === 0 ? (
                  <p
                    style={{
                      textAlign: "center",
                      color: "#94A3B8",
                      fontSize: "12px",
                      padding: "24px 0",
                    }}
                  >
                    এই ফিল্টারে কোনো অর্ডার পাওয়া যায়নি।
                  </p>
                ) : (
                  filteredMyOrders.map((ord) => {
                    const ordId = String(ord.id || ord.order_number);
                    const raw =
                      ord.order_status ||
                      ord.status ||
                      ord.courier_status ||
                      "Order Placed";
                    const cls = classifyOrder(raw);
                    return (
                      <div
                        key={ordId}
                        style={{
                          backgroundColor: "#121622",
                          border: "1px solid #1E2535",
                          borderRadius: "16px",
                          padding: "16px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <div>
                            <strong style={{ color: "#FFFFFF" }}>
                              {ord.order_number}
                            </strong>
                            <span
                              style={{
                                marginLeft: "10px",
                                fontSize: "12px",
                                color: "#94A3B8",
                              }}
                            >
                              {formatShortDate(ord.created_at)}
                            </span>
                          </div>
                          <span
                            style={{
                              padding: "3px 10px",
                              borderRadius: "999px",
                              backgroundColor: "rgba(255,255,255,0.08)",
                              color: "#E2E8F0",
                              fontSize: "11px",
                            }}
                          >
                            {cls.badgeLabel}
                          </span>
                        </div>
                        <div
                          style={{
                            marginTop: "6px",
                            color: "#E2E8F0",
                            fontSize: "14px",
                          }}
                        >
                          {getOrderPrimaryTitle(ord)}
                        </div>
                        <div
                          style={{
                            marginTop: "10px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <strong style={{ color: "#FFFFFF", fontSize: "14px" }}>
                            ৳{Number(ord.total || 0).toLocaleString("en-BD")}
                          </strong>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTrackingOrderId(ordId);
                              setActiveTab("tracking");
                            }}
                            style={{
                              background: "transparent",
                              border: "none",
                              color: "#38BDF8",
                              fontSize: "12px",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Track Parcel &gt;
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === "tracking" && (
              <div
                style={{
                  backgroundColor: "#0D1017",
                  border: "1px solid #1E2535",
                  borderRadius: "20px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: "20px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                    }}
                  >
                    Parcel Tracking
                  </h3>
                  <p
                    style={{
                      margin: "4px 0 0 0",
                      fontSize: "12px",
                      color: "#94A3B8",
                    }}
                  >
                    Track your parcel from order to delivery.
                  </p>
                </div>

                {!activeTrackedOrder ? (
                  <p
                    style={{
                      textAlign: "center",
                      color: "#94A3B8",
                      fontSize: "12px",
                      padding: "24px 0",
                    }}
                  >
                    ট্র্যাক করার মতো কোনো অর্ডার পাওয়া যায়নি।
                  </p>
                ) : (
                  <>
                    <select
                      value={String(
                        activeTrackedOrder.id || activeTrackedOrder.order_number
                      )}
                      onChange={(e) =>
                        setSelectedTrackingOrderId(e.target.value)
                      }
                      style={inputStyle}
                    >
                      {orders.map((ord) => {
                        const keyVal = String(ord.id || ord.order_number);
                        return (
                          <option key={keyVal} value={keyVal}>
                            {ord.order_number} · {getOrderPrimaryTitle(ord)}
                          </option>
                        );
                      })}
                    </select>

                    <div
                      style={{
                        backgroundColor: "#121622",
                        border: "1px solid #1E2535",
                        borderRadius: "16px",
                        padding: "20px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "14px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "11px",
                            letterSpacing: "0.08em",
                            color: "#94A3B8",
                          }}
                        >
                          ORDER NUMBER
                        </span>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "999px",
                            backgroundColor: "rgba(14,165,233,0.18)",
                            color: "#7DD3FC",
                            fontSize: "11px",
                            fontWeight: 600,
                          }}
                        >
                          {
                            classifyOrder(
                              activeTrackedOrder.order_status ||
                                activeTrackedOrder.status ||
                                activeTrackedOrder.courier_status
                            ).badgeLabel
                          }
                        </span>
                      </div>

                      <div>
                        <div
                          style={{
                            fontSize: "18px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                          }}
                        >
                          {activeTrackedOrder.order_number}
                        </div>
                        <div
                          style={{
                            fontSize: "14px",
                            color: "#E2E8F0",
                            marginTop: "2px",
                          }}
                        >
                          {getOrderPrimaryTitle(activeTrackedOrder)}
                        </div>
                        <div
                          style={{
                            fontSize: "14px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                            marginTop: "4px",
                          }}
                        >
                          ৳
                          {Number(activeTrackedOrder.total || 0).toLocaleString(
                            "en-BD"
                          )}
                        </div>
                      </div>

                      <div
                        style={{
                          borderTop: "1px solid #1E2535",
                          paddingTop: "12px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <span
                            style={{
                              display: "block",
                              fontSize: "11px",
                              color: "#94A3B8",
                            }}
                          >
                            COURIER COMPANY
                          </span>
                          <strong style={{ fontSize: "14px", color: "#FFFFFF" }}>
                            {activeTrackedOrder.courier_provider ||
                              activeTrackedOrder.courier_name ||
                              "Steadfast"}
                          </strong>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <div>
                            <span
                              style={{
                                display: "block",
                                fontSize: "11px",
                                color: "#94A3B8",
                              }}
                            >
                              TRACKING NUMBER
                            </span>
                            <strong
                              style={{ fontSize: "14px", color: "#FFFFFF" }}
                            >
                              {activeTrackedOrder.tracking_code ||
                                activeTrackedOrder.tracking_id ||
                                activeTrackedOrder.consignment_id ||
                                "Pending Assignment"}
                            </strong>
                          </div>

                          {(activeTrackedOrder.tracking_code ||
                            activeTrackedOrder.tracking_id ||
                            activeTrackedOrder.consignment_id) && (
                            <button
                              type="button"
                              onClick={() => {
                                const code = String(
                                  activeTrackedOrder.tracking_code ||
                                    activeTrackedOrder.tracking_id ||
                                    activeTrackedOrder.consignment_id
                                );
                                navigator.clipboard?.writeText(code);
                                setCopiedTracking(true);
                                setTimeout(
                                  () => setCopiedTracking(false),
                                  1800
                                );
                              }}
                              style={{
                                padding: "6px 12px",
                                borderRadius: "10px",
                                backgroundColor: "#182032",
                                border: "1px solid #2E374D",
                                color: "#E2E8F0",
                                fontSize: "12px",
                                cursor: "pointer",
                              }}
                            >
                              {copiedTracking ? "✓ Copied" : "❐ Copy"}
                            </button>
                          )}
                        </div>
                      </div>

                      <div
                        style={{
                          borderTop: "1px solid #1E2535",
                          paddingTop: "12px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#CBD5E1",
                            marginBottom: "8px",
                          }}
                        >
                          Delivery Steps
                        </div>
                        {(() => {
                          const cls = classifyOrder(
                            activeTrackedOrder.order_status ||
                              activeTrackedOrder.status ||
                              activeTrackedOrder.courier_status
                          );
                          return TRACKING_STEPS.map((step, idx) => {
                            const done = idx <= cls.stepIndex;
                            return (
                              <div
                                key={step}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "10px",
                                  fontSize: "12px",
                                  marginBottom: "6px",
                                }}
                              >
                                <span
                                  style={{
                                    width: "20px",
                                    height: "20px",
                                    borderRadius: "999px",
                                    backgroundColor: done
                                      ? "#10B981"
                                      : "#1E2535",
                                    color: done ? "#090B10" : "#94A3B8",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: "10px",
                                    fontWeight: 700,
                                  }}
                                >
                                  {done ? "✓" : idx + 1}
                                </span>
                                <span
                                  style={{
                                    color: done ? "#FFFFFF" : "#94A3B8",
                                    fontWeight: done ? 600 : 400,
                                  }}
                                >
                                  {step}
                                </span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === "history" && (
              <div
                style={{
                  backgroundColor: "#0D1017",
                  border: "1px solid #1E2535",
                  borderRadius: "20px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: "20px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                    }}
                  >
                    Parcel History
                  </h3>
                  <p
                    style={{
                      margin: "4px 0 0 0",
                      fontSize: "12px",
                      color: "#94A3B8",
                    }}
                  >
                    Your completed, returned and cancelled orders.
                  </p>
                </div>

                {historyOrders.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: "#121622",
                      border: "1px solid #1E2535",
                      borderRadius: "16px",
                      padding: "24px",
                      textAlign: "center",
                      fontSize: "12px",
                      color: "#94A3B8",
                    }}
                  >
                    এখনো কোনো Delivered, Returned বা Cancelled অর্ডার নেই।
                  </div>
                ) : (
                  historyOrders.map((ord) => {
                    const raw =
                      ord.order_status ||
                      ord.status ||
                      ord.courier_status ||
                      "Order Placed";
                    const cls = classifyOrder(raw);
                    return (
                      <div
                        key={String(ord.id || ord.order_number)}
                        style={{
                          backgroundColor: "#121622",
                          border: "1px solid #1E2535",
                          borderRadius: "16px",
                          padding: "16px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <strong style={{ color: "#FFFFFF" }}>
                            {ord.order_number}
                          </strong>
                          <span
                            style={{
                              padding: "3px 10px",
                              borderRadius: "999px",
                              backgroundColor:
                                cls.category === "delivered"
                                  ? "rgba(16,185,129,0.18)"
                                  : cls.category === "returned"
                                  ? "rgba(245,158,11,0.18)"
                                  : "rgba(244,63,94,0.18)",
                              color:
                                cls.category === "delivered"
                                  ? "#34D399"
                                  : cls.category === "returned"
                                  ? "#FCD34D"
                                  : "#FDA4AF",
                              fontSize: "11px",
                              fontWeight: 600,
                            }}
                          >
                            {cls.badgeLabel}
                          </span>
                        </div>
                        <div
                          style={{
                            marginTop: "6px",
                            color: "#E2E8F0",
                            fontSize: "14px",
                          }}
                        >
                          {getOrderPrimaryTitle(ord)}
                        </div>
                        <div
                          style={{
                            marginTop: "8px",
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "12px",
                            color: "#94A3B8",
                          }}
                        >
                          <span>{formatShortDate(ord.created_at)}</span>
                          <strong style={{ color: "#FFFFFF", fontSize: "14px" }}>
                            ৳{Number(ord.total || 0).toLocaleString("en-BD")}
                          </strong>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === "addresses" && (
              <div
                style={{
                  backgroundColor: "#0D1017",
                  border: "1px solid #1E2535",
                  borderRadius: "20px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: "20px",
                      fontWeight: 700,
                      color: "#FFFFFF",
                    }}
                  >
                    Saved Delivery Addresses
                  </h3>
                  <p
                    style={{
                      margin: "4px 0 0 0",
                      fontSize: "12px",
                      color: "#94A3B8",
                    }}
                  >
                    ৬৪ জেলা সিলেক্ট করে ঠিকানা যুক্ত করুন ও ডিফল্ট ঠিকানা সেট করুন
                  </p>
                </div>

                <form
                  onSubmit={handleAddAddress}
                  style={{
                    backgroundColor: "#121622",
                    border: "1px solid #1E2535",
                    borderRadius: "16px",
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(170px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    <select
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="Home">Home</option>
                      <option value="Office">Office</option>
                      <option value="Other">Other</option>
                    </select>
                    <input
                      type="text"
                      placeholder="প্রাপকের নাম *"
                      value={addrRecipient}
                      onChange={(e) => setAddrRecipient(e.target.value)}
                      style={inputStyle}
                    />
                    <input
                      type="tel"
                      placeholder="মোবাইল নম্বর *"
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(180px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    <select
                      value={addrDistrict}
                      onChange={(e) => setAddrDistrict(e.target.value)}
                      style={inputStyle}
                    >
                      {BANGLADESH_64_DISTRICTS.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="থানা / এলাকা"
                      value={addrThana}
                      onChange={(e) => setAddrThana(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <input
                    type="text"
                    placeholder="বাসা/হোল্ডিং, রোড, বিস্তারিত ঠিকানা *"
                    value={addrFull}
                    onChange={(e) => setAddrFull(e.target.value)}
                    style={inputStyle}
                  />

                  {addrNotice && (
                    <p style={{ margin: 0, fontSize: "12px", color: "#34D399" }}>
                      {addrNotice}
                    </p>
                  )}

                  <button
                    type="submit"
                    style={{
                      alignSelf: "flex-start",
                      padding: "10px 18px",
                      borderRadius: "10px",
                      border: "none",
                      backgroundColor: "#0EA5E9",
                      color: "#090B10",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    + Save Address
                  </button>
                </form>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
                    gap: "12px",
                  }}
                >
                  {addresses.map((addr) => (
                    <div
                      key={addr.id}
                      style={{
                        backgroundColor: "#121622",
                        border: "1px solid #1E2535",
                        borderRadius: "16px",
                        padding: "14px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "10px",
                      }}
                    >
                      <div style={{ fontSize: "12px" }}>
                        <strong style={{ color: "#FFFFFF", fontSize: "14px" }}>
                          {addr.label}
                        </strong>
                        {addr.is_default && (
                          <span
                            style={{
                              marginLeft: "8px",
                              padding: "2px 8px",
                              borderRadius: "999px",
                              backgroundColor: "rgba(16,185,129,0.2)",
                              color: "#34D399",
                              fontSize: "10px",
                            }}
                          >
                            Default
                          </span>
                        )}
                        <p style={{ margin: "6px 0 2px 0", color: "#E2E8F0" }}>
                          {addr.recipient_name} · {addr.phone}
                        </p>
                        <p style={{ margin: 0, color: "#94A3B8" }}>
                          {[addr.full_address, addr.upazila_thana, addr.district]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      </div>

                      {!addr.is_default && (
                        <button
                          type="button"
                          onClick={() => handleSetDefaultAddress(addr)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: "8px",
                            border: "1px solid #2E374D",
                            backgroundColor: "#182032",
                            color: "#FFFFFF",
                            fontSize: "11px",
                            cursor: "pointer",
                          }}
                        >
                          Set Default
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "alerts" && (
              <div
                style={{
                  backgroundColor: "#0D1017",
                  border: "1px solid #1E2535",
                  borderRadius: "20px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                    fontSize: "20px",
                    fontWeight: 700,
                    color: "#FFFFFF",
                  }}
                >
                  Notifications &amp; Alerts
                </h3>
                {notifications.length === 0 ? (
                  <p style={{ fontSize: "12px", color: "#94A3B8" }}>
                    এখনো কোনো নোটিফিকেশন আসেনি।
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => !n.is_read && handleMarkNotifRead(n.id)}
                      style={{
                        padding: "14px",
                        borderRadius: "14px",
                        backgroundColor: n.is_read ? "#10141E" : "#141B2D",
                        border: n.is_read
                          ? "1px solid #1E2535"
                          : "1px solid rgba(14,165,233,0.4)",
                        cursor: "pointer",
                      }}
                    >
                      <strong style={{ color: "#FFFFFF", fontSize: "13px" }}>
                        {n.title}
                      </strong>
                      <p
                        style={{
                          margin: "4px 0 0 0",
                          color: "#CBD5E1",
                          fontSize: "12px",
                        }}
                      >
                        {n.message}
                      </p>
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

function withCacheBust(url: string, versionKey?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const v = versionKey ?? Date.now();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(v))}`;
}

export default function Home() {
  const [loadingStore, setLoadingStore] = useState<boolean>(true);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, { size: string; color: string }>
  >({});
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
    title: `${DEFAULT_SETTINGS.heroTitleLine1 || "Style That"} ${
      DEFAULT_SETTINGS.heroTitleItalic || "Feels Like You"
    }`,
    description: DEFAULT_SETTINGS.heroDescription,
    button_text: "Shop Now",
    button_link: "#shop",
    is_active: true,
  });

  const [currentUser, setCurrentUser] = useState<CustomerProfile | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [pendingProductAfterAuth, setPendingProductAfterAuth] =
    useState<ProductItem | null>(null);
  const [pendingReviewProductAfterAuth, setPendingReviewProductAfterAuth] =
    useState<ProductItem | null>(null);
  const [openCheckoutAfterAuth, setOpenCheckoutAfterAuth] = useState(false);

  const [authIdentifier, setAuthIdentifier] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regAltPhone, setRegAltPhone] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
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
  const [reviewModalProduct, setReviewModalProduct] =
    useState<ProductItem | null>(null);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState<string>("");
  const [reviewMessage, setReviewMessage] = useState<string>("");

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryZone, setDeliveryZone] = useState<"inside" | "outside">(
    "inside"
  );
  const [paymentMethod, setPaymentMethod] = useState<
    "bKash" | "Nagad" | "Rocket"
  >("bKash");
  const [senderNumber, setSenderNumber] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{
    orderNumber: string;
    total: number;
    advance: number;
  } | null>(null);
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
    setAuthMessage(
      options?.message ||
        "অর্ডার বা রেটিং দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।"
    );
    setPendingProductAfterAuth(options?.productForBag || null);
    setPendingReviewProductAfterAuth(options?.productForReview || null);
    setOpenCheckoutAfterAuth(Boolean(options?.openBag));
    setFullPageProfileOpen(true);
  };

  const completePendingRedirectAfterAuth = (user: CustomerProfile) => {
    const productToAdd = pendingProductAfterAuth;
    const productToReview = pendingReviewProductAfterAuth;
    const shouldOpenBag = openCheckoutAfterAuth;

    setPendingProductAfterAuth(null);
    setPendingReviewProductAfterAuth(null);
    setOpenCheckoutAfterAuth(false);

    if (productToAdd && productToAdd.stock > 0 && productToAdd.active) {
      setFullPageProfileOpen(false);
      const sel = selectedVariants[productToAdd.id] || {
        size: productToAdd.sizes?.[0] || "M",
        color: productToAdd.colors?.[0] || "Default",
      };
      setCart((prev) => {
        const idx = prev.findIndex(
          (item) =>
            item.productId === productToAdd.id &&
            item.size === sel.size &&
            item.color === sel.color
        );
        if (idx > -1) {
          const updated = [...prev];
          updated[idx].quantity += 1;
          return updated;
        }
        return [
          ...prev,
          {
            productId: productToAdd.id,
            name: productToAdd.name,
            sku: productToAdd.sku,
            size: sel.size,
            color: sel.color,
            quantity: 1,
            price: productToAdd.price,
          },
        ];
      });
      setCustomerName(user.full_name || "");
      setPhone(user.phone || "");
      if (user.address) setAddress(user.address);
      setOrderSuccess(null);
      setCheckoutOpen(true);
      return;
    }

    if (shouldOpenBag) {
      setFullPageProfileOpen(false);
      setCustomerName(user.full_name || "");
      setPhone(user.phone || "");
      if (user.address) setAddress(user.address);
      setCheckoutOpen(true);
      return;
    }

    if (productToReview) {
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
        if (localWishlist && active) {
          setWishlist(JSON.parse(localWishlist));
        }

        const localSession = localStorage.getItem("ibro_active_customer");
        if (localSession) {
          cachedSession = JSON.parse(localSession) as CustomerProfile;
          if (active && cachedSession) {
            syncProfileForm(cachedSession);
          }
        }
      } catch {
        // ignore
      }

      try {
        const [sRes, pRes] = await Promise.all([
          fetch(`/api/settings?t=${nowStamp}`, { cache: "no-store" }).catch(
            () => null
          ),
          fetch(`/api/products?t=${nowStamp}`, { cache: "no-store" }).catch(
            () => null
          ),
        ]);

        let mergedSettings: StoreSettings = { ...DEFAULT_SETTINGS };
        if (sRes && sRes.ok) {
          const sData = await sRes.json();
          if (sData.settings) {
            mergedSettings = { ...mergedSettings, ...sData.settings };
          }
        } else {
          const localSettings = localStorage.getItem("ibro_store_settings");
          if (localSettings) {
            mergedSettings = { ...mergedSettings, ...JSON.parse(localSettings) };
          }
        }

        if (active) {
          setSettings(mergedSettings);
          setDataVersion(nowStamp);
          localStorage.setItem(
            "ibro_store_settings",
            JSON.stringify(mergedSettings)
          );
        }

        let publishedProducts: ProductItem[] = [];
        if (pRes && pRes.ok) {
          const pData = await pRes.json();
          if (pData.configured && Array.isArray(pData.products)) {
            publishedProducts = pData.products.filter(
              (item: ProductItem) => Boolean(item.active)
            );
            localStorage.setItem(
              "ibro_published_products",
              JSON.stringify(publishedProducts)
            );
          } else {
            const savedAdminProducts = localStorage.getItem(
              "ibro_store_products"
            );
            if (savedAdminProducts) {
              const parsed = JSON.parse(savedAdminProducts) as ProductItem[];
              publishedProducts = parsed.filter((item) => Boolean(item.active));
            }
          }
        } else {
          const cachedPublished = localStorage.getItem(
            "ibro_published_products"
          );
          if (cachedPublished) {
            publishedProducts = JSON.parse(cachedPublished);
          }
        }

        if (active) {
          setProducts(publishedProducts);
        }

        const supabase = getSupabaseClient();
        if (supabase) {
          const { data: reviewRows, error: revErr } = await supabase
            .from("product_reviews")
            .select(
              "id, product_id, customer_id, rating, comment, created_at, customer_profiles(full_name, email, phone)"
            )
            .order("created_at", { ascending: false });

          if (!revErr && Array.isArray(reviewRows) && active) {
            const mapped: ProductReview[] = reviewRows.map((r: any) => ({
              id: r.id,
              product_id: r.product_id,
              customer_id: r.customer_id,
              customer_name: r.customer_profiles?.full_name || "Customer",
              customer_email: r.customer_profiles?.email || "",
              customer_phone: r.customer_profiles?.phone || "",
              rating: r.rating,
              comment: r.comment || "",
              created_at: r.created_at,
            }));
            setReviews(mapped);
            localStorage.setItem("ibro_product_reviews", JSON.stringify(mapped));
          }

          if (cachedSession?.id || cachedSession?.email) {
            let query = supabase.from("customer_profiles").select("*");
            if (cachedSession.id) {
              query = query.eq("id", cachedSession.id);
            } else if (cachedSession.email) {
              query = query.eq("email", cachedSession.email.toLowerCase());
            }
            const { data: freshProfile } = await query.maybeSingle();
            if (freshProfile && active) {
              const mergedUser: CustomerProfile = {
                ...cachedSession,
                ...(freshProfile as CustomerProfile),
              };
              syncProfileForm(mergedUser);
              localStorage.setItem(
                "ibro_active_customer",
                JSON.stringify(mergedUser)
              );
            }
          }
        } else {
          const localReviews = localStorage.getItem("ibro_product_reviews");
          if (localReviews && active) {
            setReviews(JSON.parse(localReviews));
          }
        }
      } catch {
        // ignore
      } finally {
        if (active) {
          setLoadingStore(false);
        }
      }
    }

    loadStoreData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    async function loadCustomerOrders() {
      if (!currentUser) {
        setCustomerOrders([]);
        return;
      }
      setLoadingOrders(true);
      try {
        const normalizeOrderRow = (o: any) => ({
          ...o,
          order_status:
            o.order_status || o.status || o.courier_status || "Order Placed",
          tracking_code:
            o.tracking_code || o.tracking_id || o.consignment_id || "",
        });

        const res = await fetch(`/api/orders?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.orders)) {
            const matchedRemote = data.orders
              .filter(
                (o: any) =>
                  o.phone === currentUser.phone ||
                  (o.customer_email &&
                    o.customer_email.toLowerCase() ===
                      currentUser.email.toLowerCase()) ||
                  (o.customer_id && o.customer_id === currentUser.id)
              )
              .map(normalizeOrderRow);
            setCustomerOrders(matchedRemote);
            return;
          }
        }

        const localOrders: OrderRecord[] = JSON.parse(
          localStorage.getItem("ibro_store_orders") || "[]"
        );
        const matchedLocal = localOrders
          .filter(
            (o: any) =>
              o.phone === currentUser.phone ||
              (o.customer_email &&
                o.customer_email.toLowerCase() ===
                  currentUser.email.toLowerCase()) ||
              (o.customer_id && o.customer_id === currentUser.id)
          )
          .map(normalizeOrderRow);
        setCustomerOrders(matchedLocal);
      } catch {
        // ignore
      } finally {
        setLoadingOrders(false);
      }
    }
    loadCustomerOrders();
  }, [currentUser, orderSuccess]);

  useEffect(() => {
    const sAny = settings as any;
    const isHeroVideo =
      sAny.heroMediaType === "video" ||
      /\.(mp4|webm|ogg)(\?|$)/i.test(settings.heroBannerUrl || "");

    setHeroBanner((prev) => ({
      ...prev,
      media_type: isHeroVideo ? "video" : "image",
      media_url: settings.heroBannerUrl || prev.media_url,
      subtitle: settings.heroBadge || prev.subtitle,
      title:
        `${settings.heroTitleLine1 || ""} ${
          settings.heroTitleItalic || ""
        }`.trim() || prev.title,
      description: settings.heroDescription || prev.description,
      is_active: sAny.showHeroBanner !== false,
    }));
  }, [settings]);

  const activeProducts = products.filter((p) => Boolean(p.active));
  const shown = activeProducts.filter(
    (p) =>
      (filter === "All" ||
        p.gender === filter ||
        p.category.toLowerCase().includes(filter.toLowerCase())) &&
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()))
  );

  const getProductSelection = (p: ProductItem) => {
    return (
      selectedVariants[p.id] || {
        size: p.sizes?.[0] || "M",
        color: p.colors?.[0] || "Default",
      }
    );
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      localStorage.setItem("ibro_wishlist", JSON.stringify(next));
      return next;
    });
  };

  const getProductRatingStats = useMemo(() => {
    return (productId: string) => {
      const pReviews = reviews.filter((r) => r.product_id === productId);
      if (pReviews.length === 0) return { avg: 0, count: 0, list: [] };
      const sum = pReviews.reduce(
        (acc, item) => acc + Number(item.rating || 5),
        0
      );
      return {
        avg: Number((sum / pReviews.length).toFixed(1)),
        count: pReviews.length,
        list: pReviews,
      };
    };
  }, [reviews]);

  const addToBag = (p: ProductItem) => {
    if (!p.active || p.stock <= 0) return;

    if (!currentUser) {
      redirectToCreateProfile({
        message:
          "অর্ডার করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
        productForBag: p,
      });
      return;
    }

    const sel = getProductSelection(p);
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.productId === p.id &&
          item.size === sel.size &&
          item.color === sel.color
      );
      if (idx > -1) {
        const updated = [...prev];
        updated[idx].quantity += 1;
        return updated;
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          size: sel.size,
          color: sel.color,
          quantity: 1,
          price: p.price,
        },
      ];
    });
    setCheckoutOpen(true);
    setOrderSuccess(null);
  };

  const handleOpenBag = () => {
    if (!currentUser) {
      redirectToCreateProfile({
        message:
          "অর্ডার বা ব্যাগ চেকআউট করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
        openBag: true,
      });
      return;
    }
    setCheckoutOpen(true);
  };

  const handleOpenReviewModal = (p: ProductItem) => {
    if (!currentUser) {
      redirectToCreateProfile({
        message:
          "রেটিং বা রিভিউ দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
        productForReview: p,
      });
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
    const normalizedProfile: CustomerProfile = {
      ...profile,
      customer_code:
        profile.customer_code ||
        `CUS-${String(profile.id).slice(-5).toUpperCase()}`,
      member_since: profile.member_since || "2026",
      address: profile.address || "",
      role: profile.role || "customer",
    };

    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("customer_profiles").upsert(
        {
          id: normalizedProfile.id,
          full_name: normalizedProfile.full_name,
          email: normalizedProfile.email,
          phone: normalizedProfile.phone,
          address: normalizedProfile.address || "",
          role: normalizedProfile.role || "customer",
          password_text: normalizedProfile.password_text,
          avatar_url: normalizedProfile.avatar_url || null,
        },
        { onConflict: "email" }
      );
      if (error) {
        throw new Error(error.message);
      }
    }

    const existing: CustomerProfile[] = JSON.parse(
      localStorage.getItem("ibro_customers") || "[]"
    );
    const idx = existing.findIndex(
      (c) =>
        c.id === normalizedProfile.id ||
        (normalizedProfile.email &&
          c.email.toLowerCase() === normalizedProfile.email.toLowerCase()) ||
        c.phone === normalizedProfile.phone
    );
    if (idx > -1) {
      existing[idx] = { ...existing[idx], ...normalizedProfile };
    } else {
      existing.unshift(normalizedProfile);
    }
    localStorage.setItem("ibro_customers", JSON.stringify(existing));
    localStorage.setItem(
      "ibro_active_customer",
      JSON.stringify(normalizedProfile)
    );
  };

  const handleSendWhatsappOtp = async () => {
    setAuthError("");
    setOtpStatusMsg("");
    const targetWa = (regWhatsapp || regPhone).trim();
    if (!targetWa) {
      setAuthError("প্রথমে বাধ্যতামূলক WhatsApp নম্বর লিখুন।");
      return;
    }
    if (!regWhatsapp.trim()) {
      setRegWhatsapp(targetWa);
    }

    setOtpBusy(true);
    try {
      const res = await fetch("/api/whatsapp-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", whatsapp_number: targetWa }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "OTP পাঠানো যায়নি।");
      }
      setOtpToken(data.otpToken || "");
      setOtpSent(true);
      setOtpVerified(false);
      setOtpStatusMsg(
        data.debugCode
          ? `WhatsApp OTP পাঠানো হয়েছে (Verification Code: ${data.debugCode})`
          : "আপনার WhatsApp নম্বরে ৬ ডিজিটের OTP পাঠানো হয়েছে।"
      );
    } catch (err: any) {
      setAuthError(err?.message || "OTP পাঠাতে সমস্যা হয়েছে।");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyWhatsappOtp = async () => {
    setAuthError("");
    setOtpStatusMsg("");
    const targetWa = (regWhatsapp || regPhone).trim();
    if (!otpInput.trim()) {
      setAuthError("WhatsApp-এ আসা ৬ ডিজিটের OTP লিখুন।");
      return;
    }

    setOtpBusy(true);
    try {
      const res = await fetch("/api/whatsapp-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          whatsapp_number: targetWa,
          otp_code: otpInput.trim(),
          otp_token: otpToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        throw new Error(data.error || "OTP ভেরিফাই করা যায়নি।");
      }
      setOtpVerified(true);
      setOtpStatusMsg("✓ WhatsApp নম্বর সফলভাবে ভেরিফাই হয়েছে!");
    } catch (err: any) {
      setAuthError(err?.message || "OTP মিলছে না।");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCustomerRegister = async (
    e: React.FormEvent,
    finalAddressOverride?: string
  ) => {
    e.preventDefault();
    setAuthError("");
    setAuthMessage("");

    if (
      !regName.trim() ||
      !regEmail.trim() ||
      !regPhone.trim() ||
      !regPassword.trim()
    ) {
      setAuthError("নাম, ইমেইল, ফোন নাম্বার এবং পাসওয়ার্ড দিন।");
      return;
    }

    if (!regWhatsapp.trim()) {
      setAuthError("WhatsApp নম্বর বাধ্যতামূলক—অনুগ্রহ করে নম্বর দিন।");
      return;
    }

    if (!otpVerified) {
      setAuthError("আগে WhatsApp নম্বরে OTP পাঠিয়ে Verify OTP সম্পন্ন করুন।");
      return;
    }

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPhone = regPhone.trim();
    const resolvedAddress = (finalAddressOverride ?? regAddress).trim();

    const newProfile: CustomerProfile = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `cust-${Date.now()}`,
      customer_code: `CUS-${Math.floor(10000 + Math.random() * 89999)}`,
      member_since: "2026",
      full_name: regName.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      alternative_phone: regAltPhone.trim(),
      whatsapp_number: regWhatsapp.trim(),
      whatsapp_verified: true,
      address: resolvedAddress,
      role: "customer",
      password_text: regPassword,
      avatar_url: "",
    };

    try {
      await saveCustomerToStore(newProfile);
      syncProfileForm(newProfile);
      setRegName("");
      setRegEmail("");
      setRegPhone("");
      setRegAltPhone("");
      setRegWhatsapp("");
      setRegAddress("");
      setRegPassword("");
      setOtpInput("");
      setOtpToken("");
      setOtpSent(false);
      setOtpVerified(false);
      setOtpStatusMsg("");
      completePendingRedirectAfterAuth(newProfile);
    } catch (err: any) {
      setAuthError(err?.message || "প্রোফাইল তৈরি করতে সমস্যা হয়েছে।");
    }
  };

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthMessage("");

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
      const existing: CustomerProfile[] = JSON.parse(
        localStorage.getItem("ibro_customers") || "[]"
      );
      matched =
        existing.find(
          (c) =>
            (c.email.toLowerCase() === idVal ||
              c.phone === authIdentifier.trim() ||
              c.whatsapp_number === authIdentifier.trim()) &&
            c.password_text === authPassword
        ) || null;
    }

    if (!matched) {
      setAuthError("ইমেইল/ফোন নাম্বার অথবা পাসওয়ার্ড সঠিক নয়।");
      return;
    }

    syncProfileForm(matched);
    localStorage.setItem("ibro_active_customer", JSON.stringify(matched));
    setAuthIdentifier("");
    setAuthPassword("");
    completePendingRedirectAfterAuth(matched);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    setAuthError("");
    setAuthMessage("");
    setUploadingAvatar(true);

    try {
      let finalUrl = "";
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        if (res.ok) {
          const data = await res.json();
          if (data.url) finalUrl = withCacheBust(data.url, Date.now());
        }
      } catch {
        // fallback below
      }

      if (!finalUrl) {
        finalUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });
      }

      const updated: CustomerProfile = { ...currentUser, avatar_url: finalUrl };
      setCurrentUser(updated);
      setEditAvatarUrl(finalUrl);
      setDataVersion(Date.now());
      await saveCustomerToStore(updated);
      setAuthMessage("প্রোফাইল ছবি আপডেট হয়েছে!");
    } catch (err: any) {
      setAuthError(err?.message || "ছবি আপলোড করতে সমস্যা হয়েছে।");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setAuthError("");
    setAuthMessage("");

    const updated: CustomerProfile = {
      ...currentUser,
      full_name: editName.trim() || currentUser.full_name,
      phone: editPhone.trim() || currentUser.phone,
      address: editAddress.trim(),
      password_text: editPassword.trim() || currentUser.password_text,
      avatar_url: editAvatarUrl || currentUser.avatar_url,
    };

    try {
      await saveCustomerToStore(updated);
      syncProfileForm(updated);
      setDataVersion(Date.now());
      setAuthMessage("প্রোফাইল তথ্য সেভ হয়েছে!");
    } catch (err: any) {
      setAuthError(err?.message || "প্রোফাইল আপডেট করতে সমস্যা হয়েছে।");
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCustomerOrders([]);
    setAuthMode("register");
    localStorage.removeItem("ibro_active_customer");
    setAuthMessage("লগআউট সম্পন্ন হয়েছে।");
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalProduct) return;
    setReviewMessage("");

    if (!currentUser) {
      const targetProd = reviewModalProduct;
      setReviewModalProduct(null);
      redirectToCreateProfile({
        message: "রেটিং বা কমেন্ট দেওয়ার আগে প্রোফাইল তৈরি করুন।",
        productForReview: targetProd,
      });
      return;
    }

    const newReview: ProductReview = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `rev-${Date.now()}`,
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

    const updatedReviews = [newReview, ...reviews];
    setReviews(updatedReviews);
    localStorage.setItem(
      "ibro_product_reviews",
      JSON.stringify(updatedReviews)
    );
    setCommentInput("");
    setRatingInput(5);
    setReviewMessage("আপনার রেটিং ও কমেন্ট সফলভাবে যুক্ত হয়েছে!");
  };

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const deliveryFee =
    cart.length === 0
      ? 0
      : deliveryZone === "inside"
      ? Number(settings.deliveryFeeInsideDhaka)
      : Number(settings.deliveryFeeOutsideDhaka);
  const grandTotal = subtotal + deliveryFee;
  const requiredAdvance = Math.min(
    Number(settings.advancePaymentAmount || 150),
    grandTotal
  );

  const getMerchantNumber = () => {
    if (paymentMethod === "bKash") return settings.bkashNumber;
    if (paymentMethod === "Nagad") return settings.nagadNumber;
    return settings.rocketNumber;
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError("");

    if (!currentUser) {
      setCheckoutOpen(false);
      redirectToCreateProfile({
        message: "অর্ডার সম্পন্ন করার আগে প্রোফাইল তৈরি করুন।",
        openBag: true,
      });
      return;
    }

    if (cart.length === 0) {
      setOrderError("আপনার ব্যাগে কোনো প্রোডাক্ট নেই।");
      return;
    }
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      setOrderError("অনুগ্রহ করে নাম, মোবাইল নম্বর এবং পূর্ণ ঠিকানা দিন।");
      return;
    }
    if (!senderNumber.trim() || !transactionId.trim()) {
      setOrderError("মোবাইল নম্বর এবং Transaction ID অবশ্যই দিতে হবে।");
      return;
    }

    setSubmitting(true);
    const payload = {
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
    };

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "অর্ডার সাবমিট করতে সমস্যা হয়েছে।");
      }

      const existingOrders = JSON.parse(
        localStorage.getItem("ibro_store_orders") || "[]"
      );
      localStorage.setItem(
        "ibro_store_orders",
        JSON.stringify([data.order, ...existingOrders])
      );

      setOrderSuccess({
        orderNumber: data.order.order_number,
        total: grandTotal,
        advance: requiredAdvance,
      });
      setCart([]);
      setSenderNumber("");
      setTransactionId("");
    } catch (err: unknown) {
      setOrderError(err instanceof Error ? err.message : "Order failed");
    } finally {
      setSubmitting(false);
    }
  };

  const totalBagCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cleanWhatsapp = (settings.whatsappNumber || "8801700000000").replace(
    /[^0-9]/g,
    ""
  );

  return (
    <main className="min-h-screen bg-[#FCF9F7] text-[#26211F]">
      <div className="w-full bg-[#F6EFEA] border-b border-[#ECE2DA] py-2 px-4 text-[11px] md:text-xs text-[#5B504A]">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>✦ Reliable delivery across Bangladesh</span>
          <span>✦ Verified Advance Payment Protection</span>
          <span>✦ Customer care &amp; 24/7 support</span>
        </div>
      </div>

      <header className="sticky top-0 z-30 bg-[#FCF9F7]/95 backdrop-blur border-b border-[#EFE6DF]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <a
            className="logo flex items-center gap-2.5 shrink-0"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setFullPageProfileOpen(false);
            }}
          >
            {settings.logoUrl ? (
              <img
                src={withCacheBust(settings.logoUrl, dataVersion)}
                alt={settings.siteName}
                style={{
                  width: "36px",
                  height: "36px",
                  objectFit: "cover",
                  borderRadius: "9999px",
                  border: "1px solid #E5D8CE",
                }}
              />
            ) : (
              <span className="h-8 w-8 rounded-full bg-[#F3E5E3] text-[#9E6B6B] flex items-center justify-center font-serif text-base">
                ♡
              </span>
            )}
            <span className="font-serif text-xl tracking-tight text-[#26211F]">
              {settings.siteName}{" "}
              <small className="block text-[10px] tracking-[0.18em] uppercase font-sans text-[#7E7068]">
                {settings.siteSubName}
              </small>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[#4B413C]">
            <a
              href="#shop"
              onClick={() => {
                setFullPageProfileOpen(false);
                setFilter("All");
              }}
              className="hover:text-[#9E6B6B] transition"
            >
              Shop
            </a>
            <a
              href="#shop"
              onClick={() => {
                setFullPageProfileOpen(false);
                setFilter("Men");
              }}
              className="hover:text-[#9E6B6B] transition"
            >
              Men
            </a>
            <a
              href="#shop"
              onClick={() => {
                setFullPageProfileOpen(false);
                setFilter("Women");
              }}
              className="hover:text-[#9E6B6B] transition"
            >
              Women
            </a>
            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthMessage("");
                setFullPageProfileOpen(true);
              }}
              className="hover:text-[#9E6B6B] transition font-medium cursor-pointer"
            >
              Customer Portal
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            {!fullPageProfileOpen && (
              <div className="hidden sm:flex items-center bg-white border border-[#E5D8CE] rounded-full px-3 py-1">
                <input
                  type="text"
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-28 md:w-36 text-xs bg-transparent focus:outline-none text-[#26211F]"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthMessage("");
                setPendingProductAfterAuth(null);
                setPendingReviewProductAfterAuth(null);
                setOpenCheckoutAfterAuth(false);
                if (!currentUser) setAuthMode("register");
                setFullPageProfileOpen((prev) => !prev);
              }}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#E5D8CE] bg-white hover:bg-[#F7EFEA] text-xs font-medium text-[#26211F] transition cursor-pointer"
            >
              <span>👤</span>
              <span className="max-w-[110px] truncate">
                {fullPageProfileOpen
                  ? "Storefront"
                  : currentUser
                  ? currentUser.full_name
                  : "Create Profile"}
              </span>
            </button>

            <button
              type="button"
              className="bag-btn px-4 py-2 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold tracking-wide transition cursor-pointer"
              onClick={handleOpenBag}
            >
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
          regAltPhone={regAltPhone}
          setRegAltPhone={setRegAltPhone}
          regWhatsapp={regWhatsapp}
          setRegWhatsapp={setRegWhatsapp}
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
          onSelectAddressForCheckout={(addr) => {
            setAddress(addr);
            setEditAddress(addr);
          }}
          onBackToStore={() => setFullPageProfileOpen(false)}
        />
      ) : (
        <>
          {heroBanner.is_active && heroBanner.media_url && (
            <section className="hero relative w-full min-h-[460px] md:min-h-[580px] flex items-center overflow-hidden bg-[#EFE6DF]">
              {heroBanner.media_type === "video" ? (
                <video
                  key={withCacheBust(heroBanner.media_url, dataVersion)}
                  src={withCacheBust(heroBanner.media_url, dataVersion)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <img
                  src={withCacheBust(heroBanner.media_url, dataVersion)}
                  alt={heroBanner.title || "Hero banner"}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-[#FCF9F7]/95 via-[#FCF9F7]/75 to-transparent" />
              <div className="relative z-10 max-w-7xl mx-auto w-full px-6 md:px-10 py-14">
                <div className="max-w-xl">
                  <small className="block text-[11px] uppercase tracking-[0.22em] text-[#8A6A62] font-semibold">
                    {heroBanner.subtitle ||
                      settings.heroBadge ||
                      "NEW COLLECTION"}
                  </small>
                  <h1 className="mt-3 font-serif text-4xl sm:text-5xl md:text-6xl text-[#26211F] leading-[1.12]">
                    {settings.heroTitleLine1}{" "}
                    <i className="italic font-normal text-[#9E6B6B]">
                      {settings.heroTitleItalic}
                    </i>
                  </h1>
                  <p className="mt-4 text-sm md:text-base text-[#594E48] leading-relaxed max-w-md">
                    {heroBanner.description || settings.heroDescription}
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <a
                      className="button inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-sm font-medium transition shadow-sm"
                      href={heroBanner.button_link || "#shop"}
                    >
                      {heroBanner.button_text || "Shop Now"} →
                    </a>
                  </div>
                </div>
              </div>
            </section>
          )}

          {settings.showTrustBar && (
            <section className="trust border-y border-[#EFE6DF] bg-[#F8F3EF] py-3.5 px-4 text-xs text-[#594E48]">
              <div className="max-w-7xl mx-auto flex flex-wrap justify-around gap-4 text-center">
                <span>✦ Reliable delivery across Bangladesh</span>
                <span>✦ Verified Advance Payment Protection</span>
                <span>✦ Customer care</span>
              </div>
            </section>
          )}

          <section className="max-w-7xl mx-auto px-4 md:px-8 pt-12 pb-4">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 text-center">
              {DEFAULT_CATEGORIES.map((cat) => (
                <button
                  type="button"
                  key={cat.name}
                  onClick={() => {
                    setFilter(cat.filterKey);
                    document
                      .getElementById("shop")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="group flex flex-col items-center gap-2 cursor-pointer"
                >
                  <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-[#F5EAE7] group-hover:bg-[#EAD8D3] border border-[#EBDAD5] flex items-center justify-center text-[#7E5757] transition">
                    <span className="text-lg font-serif">
                      {cat.name.slice(0, 1)}
                    </span>
                  </div>
                  <span className="text-xs md:text-sm font-medium text-[#2E2724] group-hover:text-[#9E6B6B]">
                    {cat.name}
                  </span>
                  <span className="text-[11px] text-[#8C7D74]">Shop Now →</span>
                </button>
              ))}
            </div>
          </section>

          <section
            id="shop"
            className="shop max-w-7xl mx-auto px-4 md:px-8 py-12"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
              <div>
                <small className="text-[11px] uppercase tracking-[0.2em] text-[#8A6A62] font-semibold">
                  PUBLISHED COLLECTION
                </small>
                <h2 className="mt-1 font-serif text-3xl md:text-4xl text-[#26211F]">
                  Latest <i className="italic font-normal">Styles.</i>
                </h2>
              </div>

              <div className="tools flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {["All", "Women", "Men"].map((x) => (
                    <button
                      type="button"
                      className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                        filter === x
                          ? "active bg-[#9E6B6B] text-white"
                          : "bg-[#F4ECE7] text-[#4B413C] hover:bg-[#EAE0D9]"
                      }`}
                      onClick={() => setFilter(x)}
                      key={x}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <input
                  placeholder="Search products or SKU"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="px-4 py-1.5 rounded-full border border-[#DFD1C7] bg-white text-xs w-52 focus:outline-none focus:border-[#9E6B6B]"
                />
              </div>
            </div>

            {loadingStore ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {[1, 2, 3, 4].map((skeleton) => (
                  <div
                    key={skeleton}
                    className="bg-white rounded-2xl border border-[#EFE6DF] overflow-hidden animate-pulse"
                  >
                    <div className="aspect-[3/4] bg-[#F2EAE4]" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-3 w-20 bg-[#F2EAE4] rounded" />
                      <div className="h-4 w-3/4 bg-[#F2EAE4] rounded" />
                      <div className="h-4 w-24 bg-[#F2EAE4] rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : shown.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#EFE6DF] py-14 px-6 text-center">
                <p className="font-serif text-xl text-[#26211F]">
                  কোনো পাবলিক প্রোডাক্ট পাওয়া যায়নি
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {shown.map((p) => {
                  const sel = getProductSelection(p);
                  const isOut = p.stock <= 0;
                  const isWished = wishlist.includes(p.id);
                  const ratingInfo = getProductRatingStats(p.id);
                  const imgSrc = withCacheBust(
                    p.image_urls?.[0] || "",
                    dataVersion
                  );

                  return (
                    <article
                      key={p.id}
                      className="group bg-white rounded-2xl border border-[#EFE6DF] overflow-hidden flex flex-col justify-between transition hover:shadow-md"
                    >
                      <div>
                        <div className="relative aspect-[3/4] bg-[#F7F2EE] overflow-hidden flex items-center justify-center">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={p.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            />
                          ) : (
                            <span className="text-xs text-[#8C7D74]">
                              No Image
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleWishlist(p.id)}
                            aria-label="Wishlist"
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center text-sm shadow-sm cursor-pointer"
                          >
                            {isWished ? "❤️" : "🤍"}
                          </button>
                        </div>

                        <div className="p-4">
                          <small className="block text-[11px] text-[#8C7D74]">
                            {p.gender} · {p.category} · {p.sku}
                          </small>
                          <h3 className="mt-1 font-serif text-base font-medium text-[#26211F] line-clamp-1">
                            {p.name}
                          </h3>
                          <div className="mt-1.5">
                            <b className="text-sm font-bold text-[#26211F]">
                              ৳{Number(p.price).toLocaleString("en-BD")}
                            </b>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenReviewModal(p)}
                            className="mt-1.5 flex items-center gap-1.5 text-xs text-[#6E6058] hover:text-[#9E6B6B] cursor-pointer"
                          >
                            <span>
                              {ratingInfo.count > 0
                                ? `★ ${ratingInfo.avg} (${ratingInfo.count})`
                                : "☆☆☆☆☆ Rate & Review"}
                            </span>
                          </button>
                          <div className="variant-pills mt-3 flex flex-wrap gap-1.5">
                            {(p.sizes || []).map((sz) => (
                              <button
                                type="button"
                                key={sz}
                                className={`variant-pill px-2.5 py-1 rounded-md text-[11px] border transition cursor-pointer ${
                                  sel.size === sz
                                    ? "selected bg-[#26211F] text-white border-[#26211F]"
                                    : "bg-[#FAF6F3] text-[#4B413C] border-[#E6DBD3]"
                                }`}
                                onClick={() =>
                                  setSelectedVariants((prev) => ({
                                    ...prev,
                                    [p.id]: { ...sel, size: sz },
                                  }))
                                }
                              >
                                {sz}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="px-4 pb-4">
                        <button
                          type="button"
                          disabled={isOut}
                          onClick={() => addToBag(p)}
                          className={`w-full py-2.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                            isOut
                              ? "bg-gray-200 text-gray-500 opacity-60 cursor-not-allowed"
                              : "bg-[#F5EAE7] hover:bg-[#9E6B6B] text-[#26211F] hover:text-white"
                          }`}
                        >
                          {isOut ? "Out of Stock" : "Add to bag +"}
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
        <div
          className="modal-backdrop fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setReviewModalProduct(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#EFE6DF] max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3">
              <h3 className="font-serif text-lg text-[#26211F]">
                {reviewModalProduct.name}
              </h3>
              <button
                type="button"
                onClick={() => setReviewModalProduct(null)}
                className="w-8 h-8 rounded-full bg-[#F5EFEA] text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    type="button"
                    key={star}
                    onClick={() => setRatingInput(star)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      ratingInput >= star
                        ? "bg-[#FDF3E2] border-[#E7C27D] text-[#B87B14]"
                        : "bg-white border-[#E5D8CE] text-[#8C7D74]"
                    }`}
                  >
                    {star} ★
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                placeholder="আপনার কমেন্ট..."
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#DFD1C7] text-sm"
              />
              {reviewMessage && (
                <p className="text-xs text-[#9E6B6B] font-medium">
                  {reviewMessage}
                </p>
              )}
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer"
              >
                Submit Rating &amp; Comment
              </button>
            </form>
          </div>
        </div>
      )}

      {checkoutOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-50 bg-black/45 flex justify-end"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="drawer-panel bg-white w-full max-w-md h-full overflow-y-auto p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3.5">
              <h2 className="font-serif text-xl text-[#26211F]">
                Shopping Bag &amp; Checkout
              </h2>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5EFEA] text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {orderSuccess ? (
              <div className="mt-5 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                <h3 className="text-sm font-bold text-emerald-800">
                  ✅ অর্ডার সফলভাবে জমা হয়েছে!
                </h3>
                <p>
                  <strong>Order Number:</strong> {orderSuccess.orderNumber}
                </p>
                <p>
                  <strong>মোট বিল:</strong> ৳{orderSuccess.total} |{" "}
                  <strong>অগ্রিম জমা:</strong> ৳{orderSuccess.advance}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOrderSuccess(null);
                    setCheckoutOpen(false);
                    setFullPageProfileOpen(true);
                  }}
                  className="mt-2 px-4 py-2 rounded-full bg-[#26211F] text-white text-xs font-semibold cursor-pointer"
                >
                  View in Profile Dashboard
                </button>
              </div>
            ) : cart.length === 0 ? (
              <p className="text-xs text-[#718087] mt-8 text-center">
                আপনার ব্যাগ বর্তমানে খালি।
              </p>
            ) : (
              <form onSubmit={handleOrderSubmit} className="mt-4 space-y-3">
                {cart.map((item, idx) => (
                  <div
                    key={`${item.productId}-${item.size}-${item.color}`}
                    className="flex items-center justify-between py-2 border-b border-[#F2EAE4] text-xs"
                  >
                    <div>
                      <strong>{item.name}</strong>
                      <div className="text-[#718087]">
                        {item.size} · {item.color} · ৳{item.price}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQty(idx, -1)}
                        className="w-6 h-6 rounded border cursor-pointer"
                      >
                        -
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(idx, 1)}
                        className="w-6 h-6 rounded border cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}

                <input
                  required
                  placeholder="কাস্টমারের নাম *"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                />
                <input
                  required
                  placeholder="মোবাইল নম্বর *"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                />
                <select
                  value={deliveryZone}
                  onChange={(e) =>
                    setDeliveryZone(e.target.value as "inside" | "outside")
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                >
                  <option value="inside">
                    ঢাকার ভিতরে (৳{settings.deliveryFeeInsideDhaka})
                  </option>
                  <option value="outside">
                    ঢাকার বাইরে (৳{settings.deliveryFeeOutsideDhaka})
                  </option>
                </select>
                <textarea
                  required
                  rows={2}
                  placeholder="পূর্ণ ডেলিভারি ঠিকানা *"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                />

                <div className="p-3.5 rounded-xl bg-[#FFF9EE] border border-[#F2DCAA] text-xs space-y-2">
                  <div className="font-bold text-[#8a5300]">
                    নির্ধারিত অগ্রিম পেমেন্ট: ৳{requiredAdvance} (বাকি ৳
                    {grandTotal - requiredAdvance} ডেলিভারির সময়)
                  </div>
                  <div className="flex gap-2">
                    {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => setPaymentMethod(m)}
                        className={`px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
                          paymentMethod === m
                            ? "bg-[#9E6B6B] text-white border-[#9E6B6B]"
                            : "bg-white text-[#26211F]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-dashed border-[#d5b482]">
                    {paymentMethod}: <strong>{getMerchantNumber()}</strong>
                  </div>
                  <input
                    required
                    placeholder="যে নম্বর থেকে টাকা পাঠিয়েছেন *"
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                  />
                  <input
                    required
                    placeholder="Transaction ID (TrxID) *"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                  />
                </div>

                <div className="text-sm font-bold flex justify-between pt-1">
                  <span>Grand Total:</span>
                  <span>৳{grandTotal}</span>
                </div>

                {orderError && (
                  <p className="text-xs text-red-600">{orderError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold cursor-pointer"
                >
                  {submitting
                    ? "অর্ডার প্রসেস হচ্ছে..."
                    : `অগ্রিম ৳${requiredAdvance} পরিশোধ সাপেক্ষে অর্ডার সম্পন্ন করুন`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {!fullPageProfileOpen && (
        <a
          className="whatsapp-float fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-full bg-[#25D366] hover:bg-[#1EB958] text-white text-xs font-semibold shadow-lg transition"
          href={`https://wa.me/${cleanWhatsapp}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          💬 WhatsApp Support
        </a>
      )}
    </main>
  );
}
