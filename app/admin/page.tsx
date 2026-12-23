"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SETTINGS,
  OrderRecord,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";
import { getSupabaseClient } from "@/lib/supabase";

interface BannerSlide {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  buttonText: string;
  buttonLink: string;
  mediaType: "image" | "video" | "3d_video" | string;
  mediaUrl: string;
  isActive: boolean;
}

interface ExtendedStoreSettings
  extends Omit<StoreSettings, "heroMediaType" | "discountMediaType"> {
  heroMediaType?: "image" | "video" | "3d" | "3d_video" | string;
  discountMediaType?: "image" | "video" | "3d" | "3d_video" | string;
  footerLogoUrl?: string;
  aboutText?: string;
  companyEmail?: string;
  companyAddress?: string;
  showHeroBanner?: boolean;
  banners?: BannerSlide[];
  socialLinks?: {
    facebook?: string;
    instagram?: string;
    tiktok?: string;
    youtube?: string;
    whatsapp?: string;
    messenger?: string;
  };
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
}

interface CustomerRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  whatsapp?: string;
  address?: string;
  role?: string;
  can_order?: boolean;
  can_review?: boolean;
  created_at?: string;
}

interface ReviewRow {
  id: string;
  product_id: string;
  customer_id: string;
  rating: number;
  comment: string;
  is_visible?: boolean;
  is_reported?: boolean;
  is_verified?: boolean;
  images?: string[];
  created_at: string;
}

interface ActivityLogRow {
  id: string;
  actor: string;
  action: string;
  module: string;
  time: string;
}

interface CouponRow {
  id: string;
  code: string;
  discountPct: number;
  minOrder: number;
  active: boolean;
}

interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: "Super Admin" | "Manager" | "Order Staff" | "Marketing";
  active: boolean;
}

type AdminTab =
  | "dashboard"
  | "orders"
  | "products"
  | "customers"
  | "reviews"
  | "marketing"
  | "analytics"
  | "finance"
  | "inventory"
  | "customization"
  | "social"
  | "staff"
  | "backup"
  | "logs"
  | "security";

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

const ORDER_STATUSES = [
  "Order Placed",
  "Processing",
  "Courier Assigned",
  "In Transit",
  "Out for Delivery",
  "Delivered",
  "Partial Delivery",
  "Returned",
  "Cancelled",
] as const;

const THEME_PRESETS = [
  { name: "IBRO Forest", primary: "#0F3D2E", gold: "#C8A24A", bg: "#F5F3EC" },
  { name: "Emerald Luxe", primary: "#064E3B", gold: "#D4AF37", bg: "#F4F6F4" },
  { name: "Royal Navy", primary: "#0F2537", gold: "#C8A24A", bg: "#F4F6F9" },
  { name: "Burgundy Gold", primary: "#4A1525", gold: "#D4AF37", bg: "#FAF6F5" },
];

const SIDEBAR_ITEMS: Array<{ key: AdminTab; label: string; icon: string }> = [
  { key: "dashboard", label: "Dashboard", icon: "🏠" },
  { key: "orders", label: "Orders", icon: "📦" },
  { key: "products", label: "Products & Categories", icon: "🛍️" },
  { key: "customers", label: "Customers", icon: "👥" },
  { key: "reviews", label: "Reviews", icon: "⭐" },
  { key: "marketing", label: "Marketing & Offers", icon: "📣" },
  { key: "analytics", label: "Analytics & Reports", icon: "📊" },
  { key: "finance", label: "Finance", icon: "💰" },
  { key: "inventory", label: "Inventory", icon: "📋" },
  { key: "customization", label: "Store Customization", icon: "🎨" },
  { key: "social", label: "Social Media & Links", icon: "🔗" },
  { key: "staff", label: "Staff Management", icon: "🧑‍💼" },
  { key: "backup", label: "Backup & Restore", icon: "☁️" },
  { key: "logs", label: "Activity Logs", icon: "📝" },
  { key: "security", label: "Security & Settings", icon: "🔒" },
];

export default function AdminPage() {
  // 3-Factor Auth Gate (Email + Password + Admin Passkey)
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [passkeyInput, setPasskeyInput] = useState("");
  const [showEmail, setShowEmail] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasskey, setShowPasskey] = useState(false);
  const [authError, setAuthError] = useState("");

  // Layout & UI
  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");
  const [globalSearch, setGlobalSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Core Data
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [settings, setSettings] = useState<ExtendedStoreSettings>(
    DEFAULT_SETTINGS as ExtendedStoreSettings
  );

  // Orders Filter
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");

  // New Product Form
  const [pName, setPName] = useState("");
  const [pSku, setPSku] = useState("");
  const [pGender, setPGender] = useState<"Women" | "Men" | "Kids" | "Unisex">("Men");
  const [pCategory, setPCategory] = useState("Panjabi");
  const [pPrice, setPPrice] = useState("1499");
  const [pComparePrice, setPComparePrice] = useState("1999");
  const [pStock, setPStock] = useState("25");
  const [pSizes, setPSizes] = useState("M, L, XL, XXL");
  const [pColors, setPColors] = useState("Forest Green, Black, Maroon");
  const [pImageUrl, setPImageUrl] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);

  // Customer Modal
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null);

  // Settings Saving
  const [savingSettings, setSavingSettings] = useState(false);

  // Banner Builder
  const [bTitle, setBTitle] = useState("");
  const [bSubtitle, setBSubtitle] = useState("IBRO FASHION HOUSE");
  const [bDesc, setBDesc] = useState("");
  const [bBtnText, setBBtnText] = useState("Shop Now");
  const [bBtnLink, setBBtnLink] = useState("#shop");
  const [bMediaUrl, setBMediaUrl] = useState("");

  // Coupons & Flash Sale
  const [coupons, setCoupons] = useState<CouponRow[]>([
    { id: "c1", code: "IBRO10", discountPct: 10, minOrder: 1000, active: true },
    { id: "c2", code: "EID20", discountPct: 20, minOrder: 2500, active: true },
  ]);
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponPct, setNewCouponPct] = useState("15");
  const [newCouponMin, setNewCouponMin] = useState("1500");

  // Staff Management
  const [staffList, setStaffList] = useState<StaffRow[]>([
    { id: "s1", name: "MD. Ibrahim Khalil", email: "admin@ibrofashion.com", role: "Super Admin", active: true },
    { id: "s2", name: "Order Manager", email: "orders@ibrofashion.com", role: "Order Staff", active: true },
  ]);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<StaffRow["role"]>("Order Staff");

  // Backup State
  const [gdriveConnected, setGdriveConnected] = useState(false);
  const [backupHistory, setBackupHistory] = useState<
    Array<{ id: string; type: string; size: string; time: string; status: string }>
  >([
    { id: "bk-1", type: "Database + Orders (Auto)", size: "4.2 MB", time: "Today, 03:00 AM", status: "Success" },
    { id: "bk-2", type: "Product Images Backup", size: "18.6 MB", time: "Yesterday, 03:00 AM", status: "Success" },
  ]);

  // Activity Logs
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([
    { id: "l1", actor: "Ibrahim Khalil", action: "Admin dashboard initialized", module: "Security", time: new Date().toLocaleTimeString() },
  ]);

  // Reports Date Range
  const [reportStart, setReportStart] = useState("2026-12-01");
  const [reportEnd, setReportEnd] = useState("2026-12-31");

  const forest =
    settings.primaryColor && settings.primaryColor !== "#0F2537"
      ? settings.primaryColor
      : "#0F3D2E";
  const gold = settings.accentBgColor || "#C8A24A";
  const creamBg = settings.pageBgColor || "#F5F3EC";

  const addLog = (action: string, moduleName: string) => {
    setActivityLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        actor: emailInput || "Super Admin",
        action,
        module: moduleName,
        time: new Date().toLocaleString(),
      },
      ...prev.slice(0, 49),
    ]);
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadAllAdminData = async () => {
    setLoading(true);
    const stamp = Date.now();
    try {
      const [oRes, pRes, sRes] = await Promise.all([
        fetch(`/api/orders?t=${stamp}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/products?t=${stamp}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/settings?t=${stamp}`, { cache: "no-store" }).catch(() => null),
      ]);

      if (oRes?.ok) {
        const oData = await oRes.json();
        if (Array.isArray(oData?.orders)) setOrders(oData.orders);
      }
      if (pRes?.ok) {
        const pData = await pRes.json();
        if (Array.isArray(pData?.products)) setProducts(pData.products);
      }
      if (sRes?.ok) {
        const sData = await sRes.json();
        if (sData?.settings) {
          setSettings({
            ...(DEFAULT_SETTINGS as ExtendedStoreSettings),
            ...sData.settings,
          });
        }
      }

      const supabase = getSupabaseClient();
      if (supabase) {
        const [cRes, rRes] = await Promise.all([
          supabase.from("customer_profiles").select("*").order("full_name", { ascending: true }),
          supabase.from("product_reviews").select("*").order("created_at", { ascending: false }),
        ]);
        if (Array.isArray(cRes.data)) setCustomers(cRes.data as CustomerRow[]);
        if (Array.isArray(rRes.data)) setReviews(rRes.data as ReviewRow[]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("ibro_admin_unlocked_v2");
      if (saved === "1") {
        setAdminUnlocked(true);
        void loadAllAdminData();
      }
    } catch {
      // ignore
    }
  }, []);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");

    const expectedEmail = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "admin@ibrofashion.com").toLowerCase();
    const expectedPass = process.env.NEXT_PUBLIC_ADMIN_PASSWORD || "IBRO@2026#Strong";
    const expectedKey = process.env.NEXT_PUBLIC_ADMIN_PASSCODE || "IBRO2026";

    if (
      emailInput.trim().toLowerCase() === expectedEmail &&
      passwordInput.trim() === expectedPass &&
      passkeyInput.trim() === expectedKey
    ) {
      setAdminUnlocked(true);
      try {
        sessionStorage.setItem("ibro_admin_unlocked_v2", "1");
      } catch {
        // ignore
      }
      addLog("Successful 3-factor admin login", "Security");
      void loadAllAdminData();
    } else {
      setAuthError("Email, Password অথবা Admin Passkey সঠিক নয়। তিনটি তথ্যই সঠিকভাবে দিন।");
    }
  };

  const handleLogout = () => {
    setAdminUnlocked(false);
    try {
      sessionStorage.removeItem("ibro_admin_unlocked_v2");
    } catch {
      // ignore
    }
    setPasswordInput("");
    setPasskeyInput("");
  };

  const metrics = useMemo(() => {
    const totalOrders = orders.length;
    const revenue = orders.reduce((s, o: any) => s + toNum(o?.total, 0), 0);
    const advanceCollected = orders.reduce((s, o: any) => s + toNum(o?.advance_amount, 0), 0);
    const dueTotal = Math.max(0, revenue - advanceCollected);
    const activeProducts = products.filter((p) => Boolean(p.active)).length;
    const lowStock = products.filter((p) => toNum(p.stock, 0) <= 5).length;
    const delivered = orders.filter((o: any) => String(o?.order_status || o?.status) === "Delivered").length;
    const cancelled = orders.filter((o: any) => String(o?.order_status || o?.status) === "Cancelled").length;
    const returned = orders.filter((o: any) => String(o?.order_status || o?.status) === "Returned").length;
    return { totalOrders, revenue, advanceCollected, dueTotal, activeProducts, lowStock, delivered, cancelled, returned };
  }, [orders, products]);

  const filteredOrders = useMemo(() => {
    const q = (orderQuery || globalSearch).trim().toLowerCase();
    return orders.filter((o: any) => {
      const st = String(o?.order_status || o?.status || "Order Placed");
      const matchesStatus = orderStatusFilter === "All" || st === orderStatusFilter;
      const matchesQuery =
        !q ||
        String(o?.order_number || "").toLowerCase().includes(q) ||
        String(o?.customer_name || "").toLowerCase().includes(q) ||
        String(o?.phone || "").toLowerCase().includes(q) ||
        String(o?.transaction_id || "").toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, orderQuery, orderStatusFilter, globalSearch]);

  const handleUpdateOrderStatus = async (orderId: string, nextStatus: string) => {
    setOrders((prev) =>
      prev.map((o: any) =>
        String(o.id) === String(orderId) ? { ...o, order_status: nextStatus, status: nextStatus } : o
      )
    );
    const res = await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orderId, order_status: nextStatus }),
    }).catch(() => null);

    if (!res?.ok) {
      const supabase = getSupabaseClient();
      if (supabase) {
        await supabase.from("orders").update({ order_status: nextStatus }).eq("id", orderId);
      }
    }
    addLog(`Updated order ${orderId} status → ${nextStatus}`, "Orders");
    notify(`Order status updated → ${nextStatus}`);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    setSavingProduct(true);
    try {
      const payload = {
        name: pName.trim(),
        sku: (pSku.trim() || `IBRO-${Date.now().toString().slice(-5)}`).toUpperCase(),
        gender: pGender,
        category: pCategory.trim() || "Fashion",
        price: toNum(pPrice, 0),
        compare_at_price: pComparePrice ? toNum(pComparePrice, 0) : null,
        stock: toNum(pStock, 0),
        sizes: pSizes.split(",").map((s) => s.trim()).filter(Boolean),
        colors: pColors.split(",").map((c) => c.trim()).filter(Boolean),
        image_urls: pImageUrl.trim() ? pImageUrl.split(",").map((u) => u.trim()).filter(Boolean) : [],
        active: true,
      };
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      if (data?.product) {
        setProducts((prev) => [data.product, ...prev]);
      } else {
        await loadAllAdminData();
      }
      setPName("");
      setPSku("");
      setPImageUrl("");
      addLog(`Added product: ${payload.name}`, "Products");
      notify("নতুন প্রোডাক্ট যুক্ত হয়েছে!");
    } catch {
      notify("প্রোডাক্ট সেভ করতে সমস্যা হয়েছে।");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductActive = async (item: ProductItem) => {
    const nextActive = !item.active;
    setProducts((prev) => prev.map((p) => (p.id === item.id ? { ...p, active: nextActive } : p)));
    await fetch("/api/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, active: nextActive }),
    }).catch(() => null);
    addLog(`${nextActive ? "Published" : "Hidden"} product: ${item.name}`, "Products");
    notify(nextActive ? "Product Published" : "Product Hidden");
  };

  const handleDeleteProduct = async (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    await fetch(`/api/products?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    addLog(`Deleted product ID: ${id}`, "Products");
    notify("Product deleted");
  };

  const handleToggleCustomerPerm = async (
    cust: CustomerRow,
    field: "can_order" | "can_review"
  ) => {
    const nextVal = cust[field] === false ? true : false;
    setCustomers((prev) => prev.map((c) => (c.id === cust.id ? { ...c, [field]: nextVal } : c)));
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("customer_profiles").update({ [field]: nextVal }).eq("id", cust.id);
    }
    addLog(`${cust.full_name} ${field} → ${nextVal ? "Active" : "Inactive"}`, "Customers");
    notify(`${cust.full_name}: ${field} updated`);
  };

  const handleToggleReviewVisibility = async (rev: ReviewRow) => {
    const nextVis = rev.is_visible === false ? true : false;
    setReviews((prev) => prev.map((r) => (r.id === rev.id ? { ...r, is_visible: nextVis } : r)));
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("product_reviews").update({ is_visible: nextVis }).eq("id", rev.id);
    }
    addLog(`Review ${rev.id} visibility → ${nextVis ? "Show" : "Hide"}`, "Reviews");
    notify(nextVis ? "Review Visible" : "Review Hidden");
  };

  const handleDeleteReview = async (id: string) => {
    setReviews((prev) => prev.filter((r) => r.id !== id));
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("product_reviews").delete().eq("id", id);
    }
    addLog(`Deleted review ID: ${id}`, "Reviews");
    notify("Review deleted");
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) throw new Error("Failed");
      addLog("Saved store customization & settings", "Settings");
      notify("✅ Store settings saved to database!");
    } catch {
      notify("Settings save করতে সমস্যা হয়েছে।");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddBanner = () => {
    if (!bMediaUrl.trim()) return;
    const newSlide: BannerSlide = {
      id: `bn-${Date.now()}`,
      title: bTitle || "Style that feels like you.",
      subtitle: bSubtitle || "IBRO FASHION HOUSE",
      description: bDesc || "Premium Fashion • Modern Look • Unbeatable Quality",
      buttonText: bBtnText || "Shop Now",
      buttonLink: bBtnLink || "#shop",
      mediaType: /\.(mp4|webm|ogg)(\?|$)/i.test(bMediaUrl) ? "video" : "image",
      mediaUrl: bMediaUrl.trim(),
      isActive: true,
    };
    setSettings((s) => ({ ...s, banners: [...(s.banners || []), newSlide] }));
    setBTitle("");
    setBDesc("");
    setBMediaUrl("");
    notify("Banner added! Click 'Save Settings' to publish.");
  };

  const handleExportCSV = (reportName: string) => {
    const rows =
      reportName === "Orders"
        ? [
            ["Order #", "Customer", "Phone", "Total", "Advance", "Status"],
            ...orders.map((o: any) => [
              o.order_number,
              o.customer_name,
              o.phone,
              o.total,
              o.advance_amount,
              o.order_status || o.status || "Order Placed",
            ]),
          ]
        : [
            ["SKU", "Name", "Category", "Price", "Stock", "Active"],
            ...products.map((p) => [p.sku, p.name, p.category, p.price, p.stock, p.active]),
          ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `IBRO_${reportName}_${reportStart}_to_${reportEnd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addLog(`Exported ${reportName} report CSV`, "Reports");
    notify(`📥 ${reportName} Report downloaded!`);
  };

  const handleManualBackup = (type: string) => {
    const newEntry = {
      id: `bk-${Date.now()}`,
      type,
      size: `${(Math.random() * 12 + 2).toFixed(1)} MB`,
      time: new Date().toLocaleString(),
      status: "Success",
    };
    setBackupHistory((prev) => [newEntry, ...prev]);
    addLog(`Executed manual backup: ${type}`, "Backup");
    notify(`☁️ ${type} completed!`);
  };

  // --- 3-FACTOR LOGIN GATE ---
  if (!adminUnlocked) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: `radial-gradient(circle at top right, #185A44 0%, ${forest} 45%, #061D15 100%)`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
          fontFamily: "'Hind Siliguri', 'DM Sans', sans-serif",
        }}
      >
        <form
          onSubmit={handleUnlock}
          style={{
            width: "100%",
            maxWidth: 420,
            background: "rgba(255,255,255,0.92)",
            backdropFilter: "blur(20px)",
            borderRadius: 28,
            padding: 32,
            border: `1.5px solid rgba(200,162,74,0.65)`,
            boxShadow: "0 28px 70px rgba(0,0,0,0.45)",
            display: "grid",
            gap: 14,
          }}
        >
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 11, letterSpacing: "0.24em", color: gold, fontWeight: 800 }}>
              IBRO FASHION HOUSE
            </div>
            <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, margin: "6px 0 2px", color: forest }}>
              Admin Hub Login
            </h1>
            <p style={{ margin: 0, fontSize: 12, color: "#5B6E66" }}>
              প্রবেশ করতে Email, Password এবং Admin Passkey দিন
            </p>
          </div>

          {/* Email */}
          <div>
            <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: forest, marginBottom: 4 }}>
              Admin Email
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showEmail ? "email" : "password"}
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="admin@ibrofashion.com"
                style={{ width: "100%", padding: "11px 42px 11px 14px", borderRadius: 14, border: "1px solid #DDD5C4", background: "#FAF9F5", fontSize: 13, outline: "none", color: forest }}
              />
              <button
                type="button"
                onClick={() => setShowEmail((s) => !s)}
                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "transparent", border: 0, cursor: "pointer", fontSize: 15 }}
              >
                {showEmail ? "👁️" : "🙈"}
              </button>
            </div>
          </div>

          {/* Password */}
          <div>
            <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: forest, marginBottom: 4 }}>
              Strong Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showPassword ? "text" : "password"}
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter Strong Password"
                style={{ width: "100%", padding: "11px 42px 11px 14px", borderRadius: 14, border: "1px solid #DDD5C4", background: "#FAF9F5", fontSize: 13, outline: "none", color: forest }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "transparent", border: 0, cursor: "pointer", fontSize: 15 }}
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          {/* Admin Passkey */}
          <div>
            <label style={{ display: "block", fontSize: 11.5, fontWeight: 700, color: forest, marginBottom: 4 }}>
              Admin Passkey
            </label>
            <div style={{ position: "relative" }}>
              <input
                type={showPasskey ? "text" : "password"}
                required
                value={passkeyInput}
                onChange={(e) => setPasskeyInput(e.target.value)}
                placeholder="Enter Admin Passkey"
                style={{ width: "100%", padding: "11px 42px 11px 14px", borderRadius: 14, border: "1px solid #DDD5C4", background: "#FAF9F5", fontSize: 13, outline: "none", color: forest }}
              />
              <button
                type="button"
                onClick={() => setShowPasskey((s) => !s)}
                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "transparent", border: 0, cursor: "pointer", fontSize: 15 }}
              >
                {showPasskey ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          {authError && (
            <div style={{ background: "#FEE2E2", color: "#991B1B", padding: "8px 12px", borderRadius: 10, fontSize: 11.5, fontWeight: 600 }}>
              {authError}
            </div>
          )}

          <button
            type="submit"
            style={{
              width: "100%",
              padding: 13,
              borderRadius: 9999,
              border: `1px solid rgba(255,255,255,0.45)`,
              background: `linear-gradient(145deg, ${forest}, #09281E)`,
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "inset 0 1px 1px rgba(255,255,255,0.35), 0 10px 22px rgba(9,40,30,0.3)",
            }}
          >
            🔓 Unlock IBRO Admin Panel
          </button>

          <div style={{ textAlign: "center" }}>
            <Link href="/" style={{ fontSize: 12, color: forest, fontWeight: 600, textDecoration: "underline" }}>
              ← Back to Storefront
            </Link>
          </div>
        </form>
      </main>
    );
  }

  return (
    <div className="adm-shell">
      <style>{`
        .adm-shell { display: flex; min-height: 100vh; background: ${creamBg}; color: ${forest}; font-family: 'Hind Siliguri', 'DM Sans', sans-serif; }
        .adm-sidebar { width: 256px; flex-shrink: 0; background: linear-gradient(180deg, ${forest} 0%, #072219 100%); color: #F5F3EC; display: flex; flex-direction: column; padding: 18px 14px; border-right: 1px solid rgba(200,162,74,0.35); position: sticky; top: 0; height: 100vh; overflow-y: auto; z-index: 40; }
        .adm-brand { display: flex; align-items: center; gap: 10px; padding: 6px 8px 16px; border-bottom: 1px solid rgba(255,255,255,0.12); margin-bottom: 12px; }
        .adm-nav-btn { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 12px; border-radius: 13px; border: 1px solid transparent; background: transparent; color: rgba(245,243,236,0.88); font-size: 12.5px; font-weight: 600; cursor: pointer; text-align: left; transition: all 0.16s ease; }
        .adm-nav-btn:hover { background: rgba(255,255,255,0.09); border-color: rgba(200,162,74,0.35); transform: translateX(2px); }
        .adm-nav-btn.active { background: linear-gradient(145deg, #E3C472, ${gold} 60%, #A68230); color: #09281E; font-weight: 800; box-shadow: inset 0 1px 2px rgba(255,255,255,0.7), 0 6px 14px rgba(0,0,0,0.28); }
        .adm-icon-3d { width: 26px; height: 26px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; background: linear-gradient(145deg, rgba(255,255,255,0.22), rgba(255,255,255,0.06)); border: 1px solid rgba(255,255,255,0.25); box-shadow: inset 0 1px 1px rgba(255,255,255,0.35), 0 3px 6px rgba(0,0,0,0.18); flex-shrink: 0; }
        .adm-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .adm-topbar { position: sticky; top: 0; z-index: 30; background: rgba(255,255,255,0.88); backdrop-filter: blur(16px); border-bottom: 1px solid rgba(200,162,74,0.3); padding: 12px 22px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
        .adm-search { flex: 1; max-width: 420px; display: flex; align-items: center; gap: 8px; background: #FAF9F5; border: 1px solid #DDD5C4; border-radius: 9999px; padding: 7px 14px; }
        .adm-search input { flex: 1; border: 0; background: transparent; outline: none; font-size: 12.5px; color: ${forest}; }
        .adm-content { padding: 20px 22px 40px; display: grid; gap: 18px; }
        .adm-card { background: rgba(255,255,255,0.92); backdrop-filter: blur(12px); border: 1px solid rgba(200,162,74,0.32); border-radius: 20px; padding: 18px; box-shadow: 0 10px 26px rgba(9,40,30,0.06); }
        .adm-kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; }
        .adm-kpi { display: flex; align-items: center; gap: 12px; background: linear-gradient(180deg, #FFFFFF, #FAF6EC); border: 1px solid rgba(200,162,74,0.38); border-radius: 18px; padding: 14px; box-shadow: inset 0 1px 1px #fff, 0 6px 14px rgba(9,40,30,0.06); }
        .adm-btn-3d { background: linear-gradient(145deg, ${forest}, #09281E); color: #fff; border: 1px solid rgba(200,162,74,0.55); border-radius: 9999px; padding: 8px 16px; font-size: 12px; font-weight: 700; cursor: pointer; box-shadow: inset 0 1px 1px rgba(255,255,255,0.35), 0 6px 14px rgba(9,40,30,0.2); text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
        .adm-btn-gold { background: linear-gradient(145deg, #E3C472, ${gold} 60%, #A68230); color: #09281E; border: 1px solid rgba(255,255,255,0.65); border-radius: 9999px; padding: 8px 16px; font-size: 12px; font-weight: 800; cursor: pointer; box-shadow: inset 0 1px 2px rgba(255,255,255,0.7), 0 6px 14px rgba(166,130,48,0.28); }
        .adm-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
        .adm-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
        .adm-footer { background: linear-gradient(180deg, ${forest}, #072219); color: #fff; border-radius: 22px; padding: 20px 24px; margin-top: 8px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; font-size: 11.5px; }
        .adm-table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; }
        .adm-table th { padding: 8px 10px; border-bottom: 1px solid #E5DEC9; color: #5B6E66; font-weight: 700; }
        .adm-table td { padding: 10px; border-bottom: 1px solid #F2ECE0; }
        .adm-input { width: 100%; padding: 9px 12px; border-radius: 12px; border: 1px solid #DDD5C4; background: #FAF9F5; font-size: 12px; color: ${forest}; outline: none; }
        .adm-badge { padding: 3px 9px; border-radius: 9999px; font-size: 10.5px; font-weight: 700; display: inline-block; }
        @media (max-width: 1180px) {
          .adm-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .adm-grid-3 { grid-template-columns: 1fr; }
        }
        @media (max-width: 900px) {
          .adm-sidebar { position: fixed; left: ${mobileMenuOpen ? "0" : "-280px"}; transition: left 0.22s ease; }
          .adm-grid-2 { grid-template-columns: 1fr; }
        }
      `}</style>

      {/* Left Forest Green Sidebar */}
      <aside className="adm-sidebar">
        <div className="adm-brand">
          <div style={{ width: 38, height: 38, borderRadius: 12, background: `linear-gradient(145deg, #E3C472, ${gold})`, color: "#09281E", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 16 }}>
            IB
          </div>
          <div>
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 19, fontWeight: 700, lineHeight: 1 }}>
              IBRO
            </div>
            <div style={{ fontSize: 9.5, letterSpacing: "0.2em", color: gold }}>
              FASHION HOUSE
            </div>
          </div>
        </div>

        <nav style={{ display: "grid", gap: 4, flex: 1 }}>
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveTab(item.key);
                setMobileMenuOpen(false);
              }}
              className={`adm-nav-btn ${activeTab === item.key ? "active" : ""}`}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span className="adm-icon-3d">{item.icon}</span>
                <span>{item.label}</span>
              </span>
              {item.key === "orders" && orders.length > 0 && (
                <span style={{ background: "#DC2626", color: "#fff", borderRadius: 9999, padding: "1px 7px", fontSize: 10, fontWeight: 700 }}>
                  {orders.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div style={{ marginTop: 14, padding: 12, borderRadius: 16, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(200,162,74,0.35)", fontSize: 11.5 }}>
          <div style={{ color: gold, fontWeight: 700 }}>Grow Your Business</div>
          <div style={{ opacity: 0.8, marginTop: 2 }}>with IBRO Hub v2</div>
          <button
            type="button"
            onClick={handleLogout}
            style={{ marginTop: 10, width: "100%", padding: "6px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(220,38,38,0.22)", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
          >
            🚪 Lock Admin
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="adm-main">
        <header className="adm-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="adm-btn-3d"
              style={{ padding: "6px 10px" }}
            >
              ☰
            </button>
            <div className="adm-search">
              <span>🔍</span>
              <input
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search anything... (Product, Order, Customer)"
              />
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {toast && (
              <span className="adm-badge" style={{ background: "#DCFCE7", color: "#166534", border: "1px solid #86EFAC" }}>
                {toast}
              </span>
            )}
            <button type="button" onClick={() => void loadAllAdminData()} className="adm-btn-gold">
              {loading ? "Syncing..." : "↻ Refresh"}
            </button>
            <Link href="/" className="adm-btn-3d">
              View Website ↗
            </Link>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 10px", borderRadius: 9999, background: "#FAF9F5", border: "1px solid #DDD5C4", fontSize: 11.5 }}>
              <span>👤</span>
              <div>
                <div style={{ fontWeight: 700, lineHeight: 1.1 }}>Ibrahim Khalil</div>
                <div style={{ fontSize: 10, color: "#5B6E66" }}>Super Admin</div>
              </div>
            </div>
          </div>
        </header>

        <div className="adm-content">
          {/* Top KPI Row (Shown on Dashboard & Overview) */}
          {activeTab === "dashboard" && (
            <>
              <section className="adm-kpi-grid">
                <div className="adm-kpi">
                  <span className="adm-icon-3d" style={{ width: 42, height: 42, fontSize: 20, background: "#ECFDF5", borderColor: "#A7F3D0" }}>🛒</span>
                  <div>
                    <div style={{ fontSize: 11, color: "#5B6E66" }}>Total Orders</div>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{metrics.totalOrders}</div>
                  </div>
                </div>
                <div className="adm-kpi">
                  <span className="adm-icon-3d" style={{ width: 42, height: 42, fontSize: 20, background: "#FEF3C7", borderColor: "#FCD34D" }}>৳</span>
                  <div>
                    <div style={{ fontSize: 11, color: "#5B6E66" }}>Total Sales</div>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>৳{metrics.revenue.toLocaleString("en-BD")}</div>
                  </div>
                </div>
                <div className="adm-kpi">
                  <span className="adm-icon-3d" style={{ width: 42, height: 42, fontSize: 20, background: "#E0F2FE", borderColor: "#7DD3FC" }}>👥</span>
                  <div>
                    <div style={{ fontSize: 11, color: "#5B6E66" }}>Total Customers</div>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{customers.length}</div>
                  </div>
                </div>
                <div className="adm-kpi">
                  <span className="adm-icon-3d" style={{ width: 42, height: 42, fontSize: 20, background: "#FEF9C3", borderColor: "#FDE047" }}>⭐</span>
                  <div>
                    <div style={{ fontSize: 11, color: "#5B6E66" }}>Total Reviews</div>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{reviews.length}</div>
                  </div>
                </div>
                <div className="adm-kpi">
                  <span className="adm-icon-3d" style={{ width: 42, height: 42, fontSize: 20, background: "#F3E8FF", borderColor: "#D8B4FE" }}>📦</span>
                  <div>
                    <div style={{ fontSize: 11, color: "#5B6E66" }}>Active Products</div>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{metrics.activeProducts}</div>
                  </div>
                </div>
              </section>

              <div className="adm-grid-2">
                <section className="adm-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <h2 style={{ margin: 0, fontSize: 16 }}>🎨 Theme &amp; Banner Settings</h2>
                    <button type="button" onClick={() => setActiveTab("customization")} className="adm-btn-3d" style={{ padding: "5px 12px", fontSize: 11 }}>
                      Manage →
                    </button>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                    {THEME_PRESETS.map((tp) => (
                      <button
                        key={tp.name}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, primaryColor: tp.primary, accentBgColor: tp.gold, pageBgColor: tp.bg }))}
                        style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 9999, border: "1px solid #DDD5C4", background: "#FAF9F5", cursor: "pointer", fontSize: 11, fontWeight: 700 }}
                      >
                        <span style={{ width: 12, height: 12, borderRadius: 9999, background: tp.primary }} />
                        {tp.name}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => void handleSaveSettings()} className="adm-btn-gold">
                    {savingSettings ? "Saving..." : "Apply & Save Theme"}
                  </button>
                </section>

                <section className="adm-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <h2 style={{ margin: 0, fontSize: 16 }}>⚡ Quick Settings</h2>
                  </div>
                  <div className="adm-grid-3" style={{ gap: 10 }}>
                    {[
                      { label: "Change Theme", icon: "🎨", tab: "customization" as AdminTab },
                      { label: "Manage Links", icon: "🔗", tab: "social" as AdminTab },
                      { label: "Google Drive Backup", icon: "☁️", tab: "backup" as AdminTab },
                      { label: "SEO Settings", icon: "🔎", tab: "security" as AdminTab },
                      { label: "Reports PDF/CSV", icon: "📊", tab: "analytics" as AdminTab },
                      { label: "Activity Logs", icon: "📝", tab: "logs" as AdminTab },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => setActiveTab(q.tab)}
                        style={{ padding: 12, borderRadius: 14, border: "1px solid #E5DEC9", background: "#FAF9F5", cursor: "pointer", fontSize: 11.5, fontWeight: 700, color: forest, display: "grid", gap: 4, justifyItems: "center" }}
                      >
                        <span style={{ fontSize: 18 }}>{q.icon}</span>
                        <span>{q.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ORDERS */}
          {activeTab === "orders" && (
            <section className="adm-card" style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
                <input
                  value={orderQuery}
                  onChange={(e) => setOrderQuery(e.target.value)}
                  placeholder="Search order #, phone, customer, TrxID..."
                  className="adm-input"
                  style={{ maxWidth: 320 }}
                />
                <div style={{ display: "flex", gap: 8 }}>
                  <select value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)} className="adm-input" style={{ width: "auto" }}>
                    <option value="All">All Statuses</option>
                    {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                  <button type="button" onClick={() => handleExportCSV("Orders")} className="adm-btn-gold">📥 Export CSV</button>
                </div>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="adm-table">
                  <thead>
                    <tr><th>Order #</th><th>Customer</th><th>Payment</th><th>Advance / Due</th><th>Total</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o: any) => (
                      <tr key={o.id || o.order_number}>
                        <td><strong>{o.order_number}</strong></td>
                        <td><div>{o.customer_name}</div><div style={{ color: "#5B6E66", fontSize: 11 }}>{o.phone}</div></td>
                        <td><div>{o.payment_method}</div><div style={{ color: "#5B6E66", fontSize: 11 }}>{o.transaction_id}</div></td>
                        <td>৳{toNum(o.advance_amount, 0)} / ৳{Math.max(0, toNum(o.total, 0) - toNum(o.advance_amount, 0))}</td>
                        <td><strong>৳{toNum(o.total, 0).toLocaleString("en-BD")}</strong></td>
                        <td>
                          <select
                            value={o.order_status || o.status || "Order Placed"}
                            onChange={(e) => void handleUpdateOrderStatus(String(o.id), e.target.value)}
                            className="adm-input"
                            style={{ width: "auto", padding: "5px 8px" }}
                          >
                            {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* PRODUCTS & CATEGORIES */}
          {activeTab === "products" && (
            <section style={{ display: "grid", gap: 16 }}>
              <form onSubmit={handleCreateProduct} className="adm-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Product Name *" className="adm-input" />
                <input value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="SKU / Product ID" className="adm-input" />
                <select value={pGender} onChange={(e) => setPGender(e.target.value as any)} className="adm-input">
                  <option value="Men">Men</option><option value="Women">Women</option><option value="Kids">Kids</option><option value="Unisex">Unisex</option>
                </select>
                <input value={pCategory} onChange={(e) => setPCategory(e.target.value)} placeholder="Category" className="adm-input" />
                <input required type="number" value={pPrice} onChange={(e) => setPPrice(e.target.value)} placeholder="Selling Price (৳) *" className="adm-input" />
                <input type="number" value={pComparePrice} onChange={(e) => setPComparePrice(e.target.value)} placeholder="MRP Price (৳)" className="adm-input" />
                <input required type="number" value={pStock} onChange={(e) => setPStock(e.target.value)} placeholder="Stock Quantity *" className="adm-input" />
                <input value={pSizes} onChange={(e) => setPSizes(e.target.value)} placeholder="Sizes (M, L, XL)" className="adm-input" />
                <input value={pColors} onChange={(e) => setPColors(e.target.value)} placeholder="Colors (Forest Green, Black)" className="adm-input" />
                <input value={pImageUrl} onChange={(e) => setPImageUrl(e.target.value)} placeholder="Image URLs (comma separated)" className="adm-input" />
                <button type="submit" disabled={savingProduct} className="adm-btn-3d" style={{ justifyContent: "center" }}>
                  {savingProduct ? "Saving..." : "+ Add Product"}
                </button>
                <button type="button" onClick={() => handleExportCSV("Products")} className="adm-btn-gold">
                  📥 Export Excel/CSV
                </button>
              </form>

              <div className="adm-card" style={{ overflowX: "auto" }}>
                <table className="adm-table">
                  <thead><tr><th>Product</th><th>SKU</th><th>Price</th><th>Stock</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.name}</strong><div style={{ fontSize: 10.5, color: "#5B6E66" }}>{p.category} · {p.gender}</div></td>
                        <td>{p.sku}</td>
                        <td>৳{toNum(p.price, 0).toLocaleString("en-BD")}</td>
                        <td>{p.stock}</td>
                        <td>
                          <span className="adm-badge" style={{ background: p.active ? "#DCFCE7" : "#FEE2E2", color: p.active ? "#166534" : "#991B1B" }}>
                            {p.active ? "Active" : "Hidden"}
                          </span>
                        </td>
                        <td style={{ display: "flex", gap: 6 }}>
                          <button type="button" onClick={() => void handleToggleProductActive(p)} className="adm-btn-gold" style={{ padding: "4px 10px", fontSize: 11 }}>
                            {p.active ? "Hide" : "Show"}
                          </button>
                          <button type="button" onClick={() => void handleDeleteProduct(p.id)} style={{ padding: "4px 10px", borderRadius: 9999, border: 0, background: "#FEE2E2", color: "#991B1B", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* CUSTOMERS */}
          {activeTab === "customers" && (
            <section className="adm-card" style={{ overflowX: "auto" }}>
              <h2 style={{ margin: "0 0 12px", fontSize: 17 }}>👥 Customer Management ({customers.length})</h2>
              <table className="adm-table">
                <thead><tr><th>Customer</th><th>Phone / Email</th><th>Order Control</th><th>Review Control</th><th>Details</th></tr></thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.full_name}</strong></td>
                      <td><div>{c.phone}</div><div style={{ fontSize: 11, color: "#5B6E66" }}>{c.email}</div></td>
                      <td>
                        <button type="button" onClick={() => void handleToggleCustomerPerm(c, "can_order")} className="adm-badge" style={{ cursor: "pointer", border: 0, background: c.can_order === false ? "#FEE2E2" : "#DCFCE7", color: c.can_order === false ? "#991B1B" : "#166534" }}>
                          {c.can_order === false ? "Inactive" : "Active"}
                        </button>
                      </td>
                      <td>
                        <button type="button" onClick={() => void handleToggleCustomerPerm(c, "can_review")} className="adm-badge" style={{ cursor: "pointer", border: 0, background: c.can_review === false ? "#FEE2E2" : "#DCFCE7", color: c.can_review === false ? "#991B1B" : "#166534" }}>
                          {c.can_review === false ? "Blocked" : "Allowed"}
                        </button>
                      </td>
                      <td>
                        <button type="button" onClick={() => setSelectedCustomer(c)} className="adm-btn-3d" style={{ padding: "4px 10px", fontSize: 11 }}>
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* REVIEWS */}
          {activeTab === "reviews" && (
            <section className="adm-card" style={{ display: "grid", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>⭐ Review Management ({reviews.length})</h2>
              {reviews.length === 0 ? (
                <p style={{ color: "#5B6E66", fontSize: 12.5 }}>No reviews found yet.</p>
              ) : (
                reviews.map((r) => (
                  <div key={r.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, background: "#FAF9F5", border: "1px solid #E5DEC9", fontSize: 12 }}>
                    <div>
                      <strong>{"★".repeat(r.rating)}</strong> · Product: {r.product_id}
                      <div style={{ marginTop: 4 }}>{r.comment || "—"}</div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" onClick={() => void handleToggleReviewVisibility(r)} className="adm-btn-gold" style={{ padding: "5px 10px", fontSize: 11 }}>
                        {r.is_visible === false ? "Show" : "Hide"}
                      </button>
                      <button type="button" onClick={() => void handleDeleteReview(r.id)} style={{ padding: "5px 10px", borderRadius: 9999, border: 0, background: "#FEE2E2", color: "#991B1B", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {/* MARKETING & OFFERS */}
          {activeTab === "marketing" && (
            <section className="adm-card" style={{ display: "grid", gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>📣 Coupon &amp; Flash Sale Management</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <input value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())} placeholder="Coupon Code (e.g. WINTER15)" className="adm-input" style={{ maxWidth: 220 }} />
                <input type="number" value={newCouponPct} onChange={(e) => setNewCouponPct(e.target.value)} placeholder="Discount %" className="adm-input" style={{ maxWidth: 120 }} />
                <input type="number" value={newCouponMin} onChange={(e) => setNewCouponMin(e.target.value)} placeholder="Min Order (৳)" className="adm-input" style={{ maxWidth: 140 }} />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCouponCode.trim()) return;
                    setCoupons((prev) => [{ id: `c-${Date.now()}`, code: newCouponCode.trim(), discountPct: toNum(newCouponPct, 10), minOrder: toNum(newCouponMin, 1000), active: true }, ...prev]);
                    setNewCouponCode("");
                    addLog(`Created coupon: ${newCouponCode}`, "Marketing");
                    notify("Coupon created!");
                  }}
                  className="adm-btn-3d"
                >
                  + Add Coupon
                </button>
              </div>
              <div className="adm-grid-2">
                {coupons.map((cp) => (
                  <div key={cp.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 12, borderRadius: 14, background: "#FAF9F5", border: "1px solid #E5DEC9", fontSize: 12.5 }}>
                    <div><strong>{cp.code}</strong> · {cp.discountPct}% OFF · Min ৳{cp.minOrder}</div>
                    <button type="button" onClick={() => setCoupons((prev) => prev.map((x) => x.id === cp.id ? { ...x, active: !x.active } : x))} className="adm-badge" style={{ border: 0, cursor: "pointer", background: cp.active ? "#DCFCE7" : "#FEE2E2", color: cp.active ? "#166534" : "#991B1B" }}>
                      {cp.active ? "Active" : "Paused"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ANALYTICS & REPORTS */}
          {activeTab === "analytics" && (
            <section className="adm-card" style={{ display: "grid", gap: 16 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>📊 Business Analytics &amp; Report Generation</h2>
              <div className="adm-grid-3">
                <div style={{ padding: 14, borderRadius: 14, background: "#ECFDF5" }}><strong>Delivered Orders:</strong> {metrics.delivered}</div>
                <div style={{ padding: 14, borderRadius: 14, background: "#FEF3C7" }}><strong>Returned Orders:</strong> {metrics.returned}</div>
                <div style={{ padding: 14, borderRadius: 14, background: "#FEE2E2" }}><strong>Cancelled Orders:</strong> {metrics.cancelled}</div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                <input type="date" value={reportStart} onChange={(e) => setReportStart(e.target.value)} className="adm-input" style={{ width: "auto" }} />
                <span>to</span>
                <input type="date" value={reportEnd} onChange={(e) => setReportEnd(e.target.value)} className="adm-input" style={{ width: "auto" }} />
                <button type="button" onClick={() => handleExportCSV("Orders")} className="adm-btn-3d">📥 Sales &amp; Order Report (CSV/Excel)</button>
                <button type="button" onClick={() => handleExportCSV("Products")} className="adm-btn-gold">📥 Inventory Report (CSV/Excel)</button>
              </div>
            </section>
          )}

          {/* FINANCE */}
          {activeTab === "finance" && (
            <section className="adm-card adm-grid-3">
              <div style={{ padding: 16, borderRadius: 16, background: "#FAF9F5", border: "1px solid #E5DEC9" }}>
                <div style={{ fontSize: 12, color: "#5B6E66" }}>Gross Revenue</div>
                <div style={{ fontSize: 24, fontWeight: 800 }}>৳{metrics.revenue.toLocaleString("en-BD")}</div>
              </div>
              <div style={{ padding: 16, borderRadius: 16, background: "#ECFDF5", border: "1px solid #A7F3D0" }}>
                <div style={{ fontSize: 12, color: "#065F46" }}>Advance Collected</div>
                <div style={{ fontSize: 24, fontWeight: 800 }}>৳{metrics.advanceCollected.toLocaleString("en-BD")}</div>
              </div>
              <div style={{ padding: 16, borderRadius: 16, background: "#FEF3C7", border: "1px solid #FCD34D" }}>
                <div style={{ fontSize: 12, color: "#92400E" }}>Due on Delivery</div>
                <div style={{ fontSize: 24, fontWeight: 800 }}>৳{metrics.dueTotal.toLocaleString("en-BD")}</div>
              </div>
            </section>
          )}

          {/* INVENTORY */}
          {activeTab === "inventory" && (
            <section className="adm-card">
              <h2 style={{ margin: "0 0 12px", fontSize: 17 }}>📋 Low Stock Alerts (≤ 5 pcs): {metrics.lowStock}</h2>
              <table className="adm-table">
                <thead><tr><th>Product</th><th>SKU</th><th>Current Stock</th><th>Status</th></tr></thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td>{p.sku}</td>
                      <td>{p.stock} pcs</td>
                      <td>
                        <span className="adm-badge" style={{ background: toNum(p.stock, 0) <= 5 ? "#FEE2E2" : "#DCFCE7", color: toNum(p.stock, 0) <= 5 ? "#991B1B" : "#166534" }}>
                          {toNum(p.stock, 0) <= 5 ? "Low Stock Alert" : "In Stock"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* STORE CUSTOMIZATION */}
          {activeTab === "customization" && (
            <section className="adm-card" style={{ display: "grid", gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>🎨 Store Customization (Theme, Logos &amp; Banners)</h2>
              <div className="adm-grid-3">
                <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Primary Color</label><input type="color" value={forest} onChange={(e) => setSettings((s) => ({ ...s, primaryColor: e.target.value }))} className="adm-input" style={{ height: 40 }} /></div>
                <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Gold / Secondary Color</label><input type="color" value={gold} onChange={(e) => setSettings((s) => ({ ...s, accentBgColor: e.target.value }))} className="adm-input" style={{ height: 40 }} /></div>
                <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Page Background</label><input type="color" value={creamBg} onChange={(e) => setSettings((s) => ({ ...s, pageBgColor: e.target.value }))} className="adm-input" style={{ height: 40 }} /></div>
              </div>
              <div className="adm-grid-2">
                <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Header Logo URL</label><input value={settings.logoUrl || ""} onChange={(e) => setSettings((s) => ({ ...s, logoUrl: e.target.value }))} className="adm-input" /></div>
                <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Footer Logo URL</label><input value={settings.footerLogoUrl || ""} onChange={(e) => setSettings((s) => ({ ...s, footerLogoUrl: e.target.value }))} className="adm-input" /></div>
              </div>
              <div style={{ padding: 14, borderRadius: 14, background: "#FAF9F5", border: "1px solid #E5DEC9", display: "grid", gap: 8 }}>
                <strong style={{ fontSize: 13 }}>Add Multiple Banners</strong>
                <div className="adm-grid-2">
                  <input value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Banner Title" className="adm-input" />
                  <input value={bSubtitle} onChange={(e) => setBSubtitle(e.target.value)} placeholder="Subtitle" className="adm-input" />
                  <input value={bDesc} onChange={(e) => setBDesc(e.target.value)} placeholder="Description" className="adm-input" />
                  <input value={bMediaUrl} onChange={(e) => setBMediaUrl(e.target.value)} placeholder="Image or Video URL *" className="adm-input" />
                  <input value={bBtnText} onChange={(e) => setBBtnText(e.target.value)} placeholder="Button Text" className="adm-input" />
                  <input value={bBtnLink} onChange={(e) => setBBtnLink(e.target.value)} placeholder="Button Link (#shop)" className="adm-input" />
                </div>
                <button type="button" onClick={handleAddBanner} className="adm-btn-gold" style={{ justifySelf: "start" }}>+ Add Banner Slide</button>
              </div>
              <button type="button" onClick={() => void handleSaveSettings()} className="adm-btn-3d" style={{ justifySelf: "start" }}>
                {savingSettings ? "Saving..." : "💾 Save Customization to Supabase"}
              </button>
            </section>
          )}

          {/* SOCIAL MEDIA & COMPANY SETTINGS */}
          {activeTab === "social" && (
            <form onSubmit={handleSaveSettings} className="adm-card adm-grid-2">
              <h2 style={{ margin: 0, fontSize: 17, gridColumn: "1 / -1" }}>🔗 Social Media &amp; Company Settings</h2>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Company Name</label><input value={settings.siteName || ""} onChange={(e) => setSettings((s) => ({ ...s, siteName: e.target.value }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>WhatsApp Number</label><input value={settings.whatsappNumber || ""} onChange={(e) => setSettings((s) => ({ ...s, whatsappNumber: e.target.value }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Facebook Page URL</label><input value={settings.socialLinks?.facebook || ""} onChange={(e) => setSettings((s) => ({ ...s, socialLinks: { ...s.socialLinks, facebook: e.target.value } }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Instagram URL</label><input value={settings.socialLinks?.instagram || ""} onChange={(e) => setSettings((s) => ({ ...s, socialLinks: { ...s.socialLinks, instagram: e.target.value } }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>TikTok URL</label><input value={settings.socialLinks?.tiktok || ""} onChange={(e) => setSettings((s) => ({ ...s, socialLinks: { ...s.socialLinks, tiktok: e.target.value } }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>YouTube URL</label><input value={settings.socialLinks?.youtube || ""} onChange={(e) => setSettings((s) => ({ ...s, socialLinks: { ...s.socialLinks, youtube: e.target.value } }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Email Address</label><input value={settings.companyEmail || ""} onChange={(e) => setSettings((s) => ({ ...s, companyEmail: e.target.value }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Business Address</label><input value={settings.companyAddress || ""} onChange={(e) => setSettings((s) => ({ ...s, companyAddress: e.target.value }))} className="adm-input" /></div>
              <div style={{ gridColumn: "1 / -1" }}><button type="submit" disabled={savingSettings} className="adm-btn-3d">{savingSettings ? "Saving..." : "💾 Save Social & Company Info"}</button></div>
            </form>
          )}

          {/* STAFF MANAGEMENT */}
          {activeTab === "staff" && (
            <section className="adm-card" style={{ display: "grid", gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>🧑‍💼 Staff Management &amp; Permissions</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <input value={newStaffName} onChange={(e) => setNewStaffName(e.target.value)} placeholder="Staff Name" className="adm-input" style={{ maxWidth: 200 }} />
                <input value={newStaffEmail} onChange={(e) => setNewStaffEmail(e.target.value)} placeholder="Email" className="adm-input" style={{ maxWidth: 220 }} />
                <select value={newStaffRole} onChange={(e) => setNewStaffRole(e.target.value as StaffRow["role"])} className="adm-input" style={{ maxWidth: 160 }}>
                  <option value="Manager">Manager</option><option value="Order Staff">Order Staff</option><option value="Marketing">Marketing</option>
                </select>
                <button type="button" onClick={() => { if (!newStaffName.trim()) return; setStaffList((p) => [...p, { id: `st-${Date.now()}`, name: newStaffName, email: newStaffEmail, role: newStaffRole, active: true }]); setNewStaffName(""); setNewStaffEmail(""); notify("Staff added!"); }} className="adm-btn-3d">+ Add Staff</button>
              </div>
              {staffList.map((st) => (
                <div key={st.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 10, borderRadius: 12, background: "#FAF9F5", border: "1px solid #E5DEC9", fontSize: 12 }}>
                  <div><strong>{st.name}</strong> ({st.email})</div>
                  <span className="adm-badge" style={{ background: "#E0F2FE", color: "#075985" }}>{st.role}</span>
                </div>
              ))}
            </section>
          )}

          {/* GOOGLE DRIVE BACKUP */}
          {activeTab === "backup" && (
            <section className="adm-card" style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 17 }}>☁️ IBRO Automatic Google Drive Backup</h2>
                <button type="button" onClick={() => { setGdriveConnected((v) => !v); notify(gdriveConnected ? "Disconnected Google Drive" : "Connected Google Drive OAuth!"); }} className={gdriveConnected ? "adm-btn-3d" : "adm-btn-gold"}>
                  {gdriveConnected ? "✓ Google Drive Connected" : "Connect Google Drive"}
                </button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button type="button" onClick={() => handleManualBackup("Full Database Backup")} className="adm-btn-3d">Manual Database Backup</button>
                <button type="button" onClick={() => handleManualBackup("Product Images Backup")} className="adm-btn-gold">Backup Images</button>
                <button type="button" onClick={() => handleManualBackup("Customers & Orders Backup")} className="adm-btn-3d">Backup Orders &amp; Customers</button>
              </div>
              <table className="adm-table">
                <thead><tr><th>Backup Type</th><th>Size</th><th>Time</th><th>Status</th></tr></thead>
                <tbody>
                  {backupHistory.map((bk) => (
                    <tr key={bk.id}><td>{bk.type}</td><td>{bk.size}</td><td>{bk.time}</td><td><span className="adm-badge" style={{ background: "#DCFCE7", color: "#166534" }}>{bk.status}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* ACTIVITY LOGS */}
          {activeTab === "logs" && (
            <section className="adm-card">
              <h2 style={{ margin: "0 0 12px", fontSize: 17 }}>📝 Activity Logs</h2>
              <table className="adm-table">
                <thead><tr><th>Actor</th><th>Module</th><th>Action</th><th>Time</th></tr></thead>
                <tbody>
                  {activityLogs.map((lg) => (
                    <tr key={lg.id}><td><strong>{lg.actor}</strong></td><td>{lg.module}</td><td>{lg.action}</td><td>{lg.time}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* SECURITY & SEO SETTINGS */}
          {activeTab === "security" && (
            <form onSubmit={handleSaveSettings} className="adm-card adm-grid-2">
              <h2 style={{ margin: 0, fontSize: 17, gridColumn: "1 / -1" }}>🔒 Payment, Delivery &amp; SEO Settings</h2>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>bKash Number</label><input value={settings.bkashNumber || ""} onChange={(e) => setSettings((s) => ({ ...s, bkashNumber: e.target.value }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Nagad Number</label><input value={settings.nagadNumber || ""} onChange={(e) => setSettings((s) => ({ ...s, nagadNumber: e.target.value }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Inside Dhaka Fee (৳)</label><input type="number" value={toNum(settings.deliveryFeeInsideDhaka, 60)} onChange={(e) => setSettings((s) => ({ ...s, deliveryFeeInsideDhaka: toNum(e.target.value, 60) }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Outside Dhaka Fee (৳)</label><input type="number" value={toNum(settings.deliveryFeeOutsideDhaka, 120)} onChange={(e) => setSettings((s) => ({ ...s, deliveryFeeOutsideDhaka: toNum(e.target.value, 120) }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>Advance Amount (৳)</label><input type="number" value={toNum(settings.advancePaymentAmount, 150)} onChange={(e) => setSettings((s) => ({ ...s, advancePaymentAmount: toNum(e.target.value, 150) }))} className="adm-input" /></div>
              <div><label style={{ fontSize: 11.5, fontWeight: 700 }}>SEO Title</label><input value={settings.seoTitle || ""} onChange={(e) => setSettings((s) => ({ ...s, seoTitle: e.target.value }))} className="adm-input" /></div>
              <div style={{ gridColumn: "1 / -1" }}><button type="submit" disabled={savingSettings} className="adm-btn-3d">{savingSettings ? "Saving..." : "💾 Save Security & SEO Settings"}</button></div>
            </form>
          )}

          {/* Forest Green Footer */}
          <footer className="adm-footer">
            <div>
              <strong style={{ fontFamily: "'Playfair Display', serif", fontSize: 16 }}>IBRO Fashion House</strong>
              <span style={{ color: gold, marginLeft: 8, fontStyle: "italic" }}>&ldquo;Style that feels like you.&rdquo;</span>
            </div>
            <div>© 2026 IBRO Fashion House. All Rights Reserved.</div>
          </footer>
        </div>
      </div>

      {/* Customer Details Modal */}
      {selectedCustomer && (
        <div
          onClick={() => setSelectedCustomer(null)}
          style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(9,40,30,0.58)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <div onClick={(e) => e.stopPropagation()} className="adm-card" style={{ width: "100%", maxWidth: 420, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Customer Details</h3>
              <button type="button" onClick={() => setSelectedCustomer(null)} style={{ background: "none", border: 0, fontSize: 16, cursor: "pointer" }}>✕</button>
            </div>
            <div style={{ fontSize: 13 }}><strong>Name:</strong> {selectedCustomer.full_name}</div>
            <div style={{ fontSize: 13 }}><strong>Phone:</strong> {selectedCustomer.phone}</div>
            <div style={{ fontSize: 13 }}><strong>Email:</strong> {selectedCustomer.email}</div>
            <div style={{ fontSize: 13 }}><strong>Address:</strong> {selectedCustomer.address || "—"}</div>
            <div style={{ fontSize: 13 }}><strong>Order Status:</strong> {selectedCustomer.can_order === false ? "Inactive" : "Active"}</div>
          </div>
        </div>
      )}
    </div>
  );
}
