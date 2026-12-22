"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SETTINGS,
  OrderRecord,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";

type MediaKind = "image" | "video" | "3d_video";

interface BannerSlide {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  buttonText?: string;
  buttonLink?: string;
  mediaType: MediaKind;
  mediaUrl: string;
  isActive: boolean;
}

interface AdminStoreSettings
  extends Omit<StoreSettings, "heroMediaType" | "discountMediaType"> {
  footerLogoUrl?: string;
  aboutText?: string;
  socialLinks?: {
    facebook?: string;
    instagram?: string;
    tiktok?: string;
    youtube?: string;
    whatsapp?: string;
  };
  banners?: BannerSlide[];
  heroMediaType?: MediaKind;
  discountMediaType?: MediaKind;
  showHeroBanner?: boolean;
}

type AdminProduct = ProductItem & {
  purchase_cost?: number;
};

type AdminTab =
  | "overview"
  | "orders"
  | "products"
  | "editor"
  | "payments"
  | "backup";

const DEFAULT_SOCIAL = {
  facebook: "https://facebook.com",
  instagram: "https://instagram.com",
  tiktok: "https://tiktok.com",
  youtube: "https://youtube.com",
  whatsapp: "8801700000000",
};

const EMPTY_PRODUCT = {
  name: "",
  slug: "",
  sku: "",
  category: "Men",
  gender: "Men",
  price: 1290,
  compare_at_price: 1590,
  purchase_cost: 700,
  stock: 20,
  sizesText: "M, L, XL",
  colorsText: "Forest Green, Black",
  imageUrlsText: "",
  description: "",
  active: true,
};

function normalizeMediaType(val: unknown, fallbackUrl = ""): MediaKind {
  if (val === "image" || val === "video" || val === "3d_video") return val;
  if (val === "3d") return "3d_video";
  return detectMediaType(fallbackUrl);
}

function detectMediaType(url: string): MediaKind {
  const lower = (url || "").toLowerCase();
  if (/\.(glb|gltf)(\?|$)/i.test(lower)) return "3d_video";
  if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(lower)) return "video";
  return "image";
}

function buildInitialSettings(): AdminStoreSettings {
  const base = DEFAULT_SETTINGS as Partial<AdminStoreSettings>;
  return {
    ...(DEFAULT_SETTINGS as StoreSettings),
    ...base,
    primaryColor:
      base.primaryColor && base.primaryColor !== "#0F2537"
        ? base.primaryColor
        : "#0F3D2E",
    accentBgColor: base.accentBgColor || "#C8A24A",
    pageBgColor: base.pageBgColor || "#F5F3EC",
    heroMediaType: normalizeMediaType(
      base.heroMediaType,
      base.heroBannerUrl || ""
    ),
    discountMediaType: normalizeMediaType(
      base.discountMediaType,
      base.discountBannerUrl || ""
    ),
    footerLogoUrl: base.footerLogoUrl || base.logoUrl || "",
    aboutText:
      base.aboutText ||
      "IBRO Fashion House is a premium fashion brand in Bangladesh, dedicated to bringing you the latest trends with quality and elegance.",
    socialLinks: {
      ...DEFAULT_SOCIAL,
      ...(base.socialLinks || {}),
    },
    banners: Array.isArray(base.banners)
      ? base.banners.map((b) => ({
          ...b,
          mediaType: normalizeMediaType(b.mediaType, b.mediaUrl),
        }))
      : [],
  };
}

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [pendingDeleteOrderId, setPendingDeleteOrderId] = useState<string | null>(
    null
  );

  const [settings, setSettings] = useState<AdminStoreSettings>(
    buildInitialSettings
  );
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    const stamp = Date.now();
    try {
      const [sRes, pRes, oRes] = await Promise.all([
        fetch(`/api/settings?t=${stamp}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/products?all=1&t=${stamp}`, { cache: "no-store" }).catch(
          () => null
        ),
        fetch(`/api/orders?t=${stamp}`, { cache: "no-store" }).catch(() => null),
      ]);

      if (sRes?.ok) {
        const sData = await sRes.json();
        if (sData.settings) {
          const incoming = sData.settings as Partial<AdminStoreSettings>;
          setSettings((prev) => ({
            ...prev,
            ...incoming,
            heroMediaType: normalizeMediaType(
              incoming.heroMediaType ?? prev.heroMediaType,
              incoming.heroBannerUrl || prev.heroBannerUrl || ""
            ),
            discountMediaType: normalizeMediaType(
              incoming.discountMediaType ?? prev.discountMediaType,
              incoming.discountBannerUrl || prev.discountBannerUrl || ""
            ),
            socialLinks: {
              ...DEFAULT_SOCIAL,
              ...(incoming.socialLinks || {}),
            },
            banners: Array.isArray(incoming.banners)
              ? incoming.banners.map((b) => ({
                  ...b,
                  mediaType: normalizeMediaType(b.mediaType, b.mediaUrl),
                }))
              : prev.banners || [],
          }));
        }
      }

      if (pRes?.ok) {
        const pData = await pRes.json();
        if (Array.isArray(pData.products)) {
          setProducts(pData.products as AdminProduct[]);
        }
      }

      if (oRes?.ok) {
        const oData = await oRes.json();
        if (Array.isArray(oData.orders)) {
          setOrders(oData.orders as OrderRecord[]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("ibro_admin_auth") === "1") {
        setAuthenticated(true);
        void loadAdminData();
      }
    } catch {
      // ignore
    }
  }, [loadAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setLoggingIn(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_admin",
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setAuthError(data.error || "লগইন ব্যর্থ হয়েছে।");
        return;
      }
      setAuthenticated(true);
      try {
        sessionStorage.setItem("ibro_admin_auth", "1");
      } catch {
        // ignore
      }
      await loadAdminData();
    } catch {
      setAuthError("সার্ভারের সাথে সংযোগ করা যাচ্ছে না।");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setAuthenticated(false);
    try {
      sessionStorage.removeItem("ibro_admin_auth");
    } catch {
      // ignore
    }
  };

  const uploadMedia = async (files: FileList | null, targetKey: string) => {
    if (!files || files.length === 0) return;
    setUploadingField(targetKey);
    setStatusMsg("");
    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const fd = new FormData();
        fd.append("file", files[i]);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok || !data.url) {
          throw new Error(data.error || "মিডিয়া আপলোড ব্যর্থ হয়েছে।");
        }
        uploadedUrls.push(String(data.url));
      }

      if (targetKey === "header_logo" && uploadedUrls[0]) {
        setSettings((prev) => ({ ...prev, logoUrl: uploadedUrls[0] }));
      } else if (targetKey === "footer_logo" && uploadedUrls[0]) {
        setSettings((prev) => ({ ...prev, footerLogoUrl: uploadedUrls[0] }));
      } else if (targetKey === "hero_banner" && uploadedUrls[0]) {
        setSettings((prev) => ({
          ...prev,
          heroBannerUrl: uploadedUrls[0],
          heroMediaType: detectMediaType(uploadedUrls[0]),
        }));
      } else if (targetKey === "discount_banner" && uploadedUrls[0]) {
        setSettings((prev) => ({
          ...prev,
          discountBannerUrl: uploadedUrls[0],
          discountMediaType: detectMediaType(uploadedUrls[0]),
        }));
      } else if (targetKey === "product_image") {
        setProductForm((prev) => ({
          ...prev,
          imageUrlsText: prev.imageUrlsText
            ? `${prev.imageUrlsText}, ${uploadedUrls.join(", ")}`
            : uploadedUrls.join(", "),
        }));
      }
      setStatusMsg("✅ মিডিয়া আপলোড সম্পন্ন হয়েছে। Save চাপুন।");
    } catch (err: unknown) {
      setStatusMsg(`❌ ${err instanceof Error ? err.message : "Upload failed"}`);
    } finally {
      setUploadingField(null);
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    setStatusMsg("");
    try {
      const firstActive =
        (settings.banners || []).find((b) => b.isActive) ||
        (settings.banners || [])[0];
      const payload: AdminStoreSettings = {
        ...settings,
        heroBannerUrl: firstActive?.mediaUrl || settings.heroBannerUrl || "",
        heroMediaType: normalizeMediaType(
          firstActive?.mediaType || settings.heroMediaType,
          firstActive?.mediaUrl || settings.heroBannerUrl || ""
        ),
        footerLogoUrl: settings.footerLogoUrl || settings.logoUrl || "",
        socialLinks: {
          ...DEFAULT_SOCIAL,
          ...(settings.socialLinks || {}),
        },
      };

      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_settings", settings: payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.saved) {
        throw new Error(data.error || "সেটিংস সেভ করা যায়নি।");
      }
      setStatusMsg("✅ সব সেটিংস সফলভাবে সেভ হয়েছে!");
      await loadAdminData();
    } catch (err: unknown) {
      setStatusMsg(`❌ ${err instanceof Error ? err.message : "Save failed"}`);
    } finally {
      setSavingSettings(false);
    }
  };

  const addBannerSlide = () => {
    const next: BannerSlide = {
      id: `banner_${Date.now()}`,
      title: "New Collection",
      subtitle: "IBRO FASHION HOUSE",
      description: "Premium Fashion • Modern Look • Unbeatable Quality",
      buttonText: "Shop Now",
      buttonLink: "#shop",
      mediaType: "image",
      mediaUrl: settings.heroBannerUrl || "",
      isActive: true,
    };
    setSettings((prev) => ({
      ...prev,
      banners: [...(prev.banners || []), next],
    }));
  };

  const updateBannerSlide = (idx: number, patch: Partial<BannerSlide>) => {
    setSettings((prev) => {
      const list = [...(prev.banners || [])];
      if (!list[idx]) return prev;
      list[idx] = { ...list[idx], ...patch };
      return { ...prev, banners: list };
    });
  };

  const removeBannerSlide = (idx: number) => {
    setSettings((prev) => ({
      ...prev,
      banners: (prev.banners || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg("");
    const payload = {
      ...(editingProductId ? { id: editingProductId } : {}),
      name: productForm.name.trim(),
      slug:
        productForm.slug.trim() ||
        productForm.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-"),
      sku: productForm.sku.trim() || `IBRO-${Date.now().toString().slice(-4)}`,
      category: productForm.category.trim() || "Men",
      gender: productForm.gender.trim() || "Men",
      price: Number(productForm.price),
      compare_at_price: Number(productForm.compare_at_price) || null,
      purchase_cost: Number(productForm.purchase_cost) || 0,
      stock: Number(productForm.stock) || 0,
      sizes: productForm.sizesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      colors: productForm.colorsText
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
      image_urls: productForm.imageUrlsText
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean),
      description: productForm.description.trim(),
      active: Boolean(productForm.active),
    };

    const res = await fetch("/api/products", {
      method: editingProductId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(`❌ ${data.error || "প্রোডাক্ট সেভ করা যায়নি।"}`);
      return;
    }
    setProductForm(EMPTY_PRODUCT);
    setEditingProductId(null);
    setStatusMsg("✅ প্রোডাক্ট সেভ হয়েছে!");
    await loadAdminData();
  };

  const handleToggleProduct = async (p: AdminProduct) => {
    const res = await fetch("/api/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...p, active: !p.active }),
    });
    if (res.ok) {
      setStatusMsg(
        !p.active ? "🌐 প্রোডাক্ট Public করা হয়েছে।" : "🙈 প্রোডাক্ট Hide করা হয়েছে।"
      );
      await loadAdminData();
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await fetch(`/api/products?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setStatusMsg("🗑️ প্রোডাক্ট ডিলিট হয়েছে।");
      await loadAdminData();
    }
  };

  const handlePatchOrder = async (
    id: string,
    patch: Partial<Pick<OrderRecord, "order_status" | "payment_status">>
  ) => {
    const res = await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      setStatusMsg("✅ অর্ডার আপডেট হয়েছে!");
      await loadAdminData();
    }
  };

  const handleDeleteOrder = async (order: OrderRecord) => {
    const params = new URLSearchParams();
    if (order.id) params.set("id", String(order.id));
    if (order.order_number) params.set("order_number", String(order.order_number));
    const res = await fetch(`/api/orders?${params.toString()}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPendingDeleteOrderId(null);
      setStatusMsg(`🗑️ অর্ডার (${order.order_number}) ডিলিট হয়েছে।`);
      await loadAdminData();
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            settings,
            products,
            orders,
          },
          null,
          2
        ),
      ],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `IBRO_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("📦 JSON ব্যাকআপ ডাউনলোড হয়েছে।");
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        String(o.order_number || "").toLowerCase().includes(q) ||
        String(o.customer_name || "").toLowerCase().includes(q) ||
        String(o.phone || "").toLowerCase().includes(q) ||
        String(o.transaction_id || "").toLowerCase().includes(q)
    );
  }, [orders, orderSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  if (!authenticated) {
    return (
      <main className="min-h-screen bg-[#F5F3EC] text-[#0F3D2E] flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md bg-white rounded-3xl border border-[#E5DEC9] p-7 shadow-sm space-y-4"
        >
          <div className="text-center">
            <div className="text-xs uppercase tracking-[0.22em] text-[#C8A24A] font-bold">
              IBRO FASHION HOUSE
            </div>
            <h1 className="text-2xl font-bold mt-1">Admin Panel Login</h1>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Admin Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-sm"
            />
          </div>
          {authError && (
            <p className="text-xs text-red-600 font-semibold">{authError}</p>
          )}
          <button
            type="submit"
            disabled={loggingIn}
            className="w-full py-2.5 rounded-full bg-[#0F3D2E] text-white text-sm font-bold cursor-pointer"
          >
            {loggingIn ? "Verifying..." : "Login to Admin"}
          </button>
          <div className="text-center">
            <Link href="/" className="text-xs underline text-[#5B6E66]">
              ← Back to Storefront
            </Link>
          </div>
        </form>
      </main>
    );
  }

  const totalRevenue = orders.reduce((acc, o) => acc + Number(o.total || 0), 0);
  const pendingOrders = orders.filter(
    (o) => String(o.order_status || "").toLowerCase() === "pending"
  ).length;
  const verifiedPayments = orders.filter(
    (o) => o.payment_status === "verified"
  ).length;
  const publicProducts = products.filter((p) => Boolean(p.active)).length;
  const social = settings.socialLinks || DEFAULT_SOCIAL;

  return (
    <main className="min-h-screen bg-[#F5F3EC] text-[#0F3D2E] p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-5">
        <header className="bg-[#0F3D2E] text-white rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 border border-[#C8A24A]/40">
          <div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-[#C8A24A] font-bold">
              IBRO Control Center
            </div>
            <h1 className="text-2xl font-bold">Admin Panel</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              View Storefront
            </Link>
            <button
              type="button"
              onClick={() => void loadAdminData()}
              className="px-4 py-2 rounded-full bg-[#C8A24A] text-[#09281E] text-xs font-bold cursor-pointer"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-bold cursor-pointer"
            >
              Logout
            </button>
          </div>
        </header>

        <nav className="flex flex-wrap gap-2">
          {(
            [
              ["overview", "Overview"],
              ["orders", `Orders (${orders.length})`],
              ["products", `Products (${products.length})`],
              ["editor", "Branding & Banners"],
              ["payments", "Payments & Delivery"],
              ["backup", "Backup & Export"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer border ${
                tab === key
                  ? "bg-[#0F3D2E] text-white border-[#0F3D2E]"
                  : "bg-white text-[#0F3D2E] border-[#E5DEC9]"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {statusMsg && (
          <div className="bg-white border border-[#C8A24A] rounded-2xl px-4 py-3 text-xs font-bold">
            {statusMsg}
          </div>
        )}
        {loading && <div className="text-xs text-[#5B6E66]">Loading data...</div>}

        {tab === "overview" && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5">
              <div className="text-xs text-[#5B6E66]">Total Orders</div>
              <div className="text-2xl font-bold mt-1">{orders.length}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5">
              <div className="text-xs text-[#5B6E66]">Pending Orders</div>
              <div className="text-2xl font-bold mt-1">{pendingOrders}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5">
              <div className="text-xs text-[#5B6E66]">Verified Payments</div>
              <div className="text-2xl font-bold mt-1">{verifiedPayments}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5">
              <div className="text-xs text-[#5B6E66]">Public Products / Revenue</div>
              <div className="text-2xl font-bold mt-1">
                {publicProducts} · ৳{totalRevenue.toLocaleString("en-BD")}
              </div>
            </div>
          </section>
        )}

        {tab === "orders" && (
          <section className="bg-white rounded-3xl border border-[#E5DEC9] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-bold text-base">Order Management</h2>
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order #, name, phone, TrxID..."
                className="px-3.5 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs w-full sm:w-72"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DEC9]">
                    <th className="py-2 pr-3">Order #</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Payment</th>
                    <th className="py-2 pr-3">Order Status</th>
                    <th className="py-2 pr-3">Verify</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((o) => {
                    const key = o.id || o.order_number;
                    return (
                      <tr key={key} className="border-b border-[#F3EFE6]">
                        <td className="py-2.5 pr-3 font-bold">{o.order_number}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold">
                            {o.customer_name} ({o.phone})
                          </div>
                          <div className="text-[11px] text-[#5B6E66]">
                            {o.delivery_address}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-bold">
                            {o.payment_method} · Adv ৳{o.advance_amount} / Total ৳
                            {o.total}
                          </div>
                          <div className="text-[11px] text-[#5B6E66]">
                            Sender: {o.sender_number} · Trx: {o.transaction_id}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <select
                            value={o.order_status || "Pending"}
                            onChange={(e) =>
                              void handlePatchOrder(o.id, {
                                order_status: e.target
                                  .value as OrderRecord["order_status"],
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-[#DDD5C4] bg-[#FAF9F5]"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Confirmed">Confirmed</option>
                            <option value="Processing">Processing</option>
                            <option value="Shipped">Shipped</option>
                            <option value="Delivered">Delivered</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-2.5 pr-3">
                          <select
                            value={o.payment_status || "pending_verification"}
                            onChange={(e) =>
                              void handlePatchOrder(o.id, {
                                payment_status: e.target
                                  .value as OrderRecord["payment_status"],
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-[#DDD5C4] bg-[#FAF9F5]"
                          >
                            <option value="pending_verification">Pending</option>
                            <option value="verified">Verified</option>
                            <option value="rejected">Rejected</option>
                          </select>
                        </td>
                        <td className="py-2.5">
                          {pendingDeleteOrderId === key ? (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteOrder(o)}
                                className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteOrderId(null)}
                                className="px-2.5 py-1 rounded border text-[11px] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteOrderId(key)}
                              className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-[11px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "products" && (
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleSaveProduct}
              className="bg-white rounded-3xl border border-[#E5DEC9] p-5 space-y-3"
            >
              <h2 className="font-bold text-base">
                {editingProductId ? "Edit Product" : "Add Product"}
              </h2>
              <input
                required
                placeholder="Product Name *"
                value={productForm.name}
                onChange={(e) =>
                  setProductForm({ ...productForm, name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="SKU"
                  value={productForm.sku}
                  onChange={(e) =>
                    setProductForm({ ...productForm, sku: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
                <input
                  placeholder="Category"
                  value={productForm.category}
                  onChange={(e) =>
                    setProductForm({ ...productForm, category: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  required
                  placeholder="Price"
                  value={productForm.price}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      price: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
                <input
                  type="number"
                  placeholder="Compare"
                  value={productForm.compare_at_price}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      compare_at_price: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
                <input
                  type="number"
                  placeholder="Stock"
                  value={productForm.stock}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      stock: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Purchase Cost (৳)"
                  value={productForm.purchase_cost}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      purchase_cost: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
                <input
                  placeholder="Sizes (M, L, XL)"
                  value={productForm.sizesText}
                  onChange={(e) =>
                    setProductForm({ ...productForm, sizesText: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <input
                placeholder="Colors (Black, Gold)"
                value={productForm.colorsText}
                onChange={(e) =>
                  setProductForm({ ...productForm, colorsText: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
              />
              <input
                placeholder="Image URLs (comma separated)"
                value={productForm.imageUrlsText}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    imageUrlsText: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
              />
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => void uploadMedia(e.target.files, "product_image")}
                className="text-[11px]"
              />
              {uploadingField === "product_image" && (
                <div className="text-[11px] text-[#C8A24A]">Uploading...</div>
              )}
              <textarea
                rows={2}
                placeholder="Description"
                value={productForm.description}
                onChange={(e) =>
                  setProductForm({ ...productForm, description: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
              />
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={productForm.active}
                  onChange={(e) =>
                    setProductForm({ ...productForm, active: e.target.checked })
                  }
                />
                Public / Active in Storefront
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-full bg-[#0F3D2E] text-white text-xs font-bold cursor-pointer"
                >
                  {editingProductId ? "Update Product" : "Save Product"}
                </button>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProductId(null);
                      setProductForm(EMPTY_PRODUCT);
                    }}
                    className="px-3 py-2 rounded-full border border-[#DDD5C4] text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-2 bg-white rounded-3xl border border-[#E5DEC9] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-base">Product Catalog</h2>
                <input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search name, SKU, category..."
                  className="px-3 py-1.5 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border border-[#EFEAE0] bg-[#FAF9F5]"
                >
                  <div>
                    <div className="text-xs font-bold">{p.name}</div>
                    <div className="text-[11px] text-[#5B6E66]">
                      SKU: {p.sku} · ৳{p.price} · Stock: {p.stock} ·{" "}
                      <span className="font-semibold">
                        {p.active ? "Public" : "Hidden"}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleProduct(p)}
                      className="px-3 py-1 rounded-full border border-[#DDD5C4] bg-white text-[11px] font-bold cursor-pointer"
                    >
                      {p.active ? "Hide" : "Publish"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(p.id);
                        setProductForm({
                          name: p.name,
                          slug: p.slug || "",
                          sku: p.sku,
                          category: p.category,
                          gender: p.gender,
                          price: p.price,
                          compare_at_price: p.compare_at_price ?? p.price,
                          purchase_cost: Number(p.purchase_cost ?? 0),
                          stock: p.stock,
                          sizesText: (p.sizes || ["M"]).join(", "),
                          colorsText: (p.colors || ["Default"]).join(", "),
                          imageUrlsText: (p.image_urls || []).join(", "),
                          description: p.description || "",
                          active: Boolean(p.active),
                        });
                      }}
                      className="px-3 py-1 rounded-full bg-[#0F3D2E] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(p.id)}
                      className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "editor" && (
          <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-5">
            <div className="bg-white rounded-3xl border border-[#E5DEC9] p-6 space-y-4">
              <h2 className="text-base font-bold">
                Brand Logos, About Us &amp; Social Links
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Header Logo URL
                  </label>
                  <input
                    value={settings.logoUrl || ""}
                    onChange={(e) =>
                      setSettings({ ...settings, logoUrl: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void uploadMedia(e.target.files, "header_logo")}
                    className="mt-1.5 text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Footer Logo URL
                  </label>
                  <input
                    value={settings.footerLogoUrl || ""}
                    onChange={(e) =>
                      setSettings({ ...settings, footerLogoUrl: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void uploadMedia(e.target.files, "footer_logo")}
                    className="mt-1.5 text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Footer About Us Text
                </label>
                <textarea
                  rows={2}
                  value={settings.aboutText || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, aboutText: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {(
                  ["facebook", "instagram", "tiktok", "youtube", "whatsapp"] as const
                ).map((net) => (
                  <div key={net}>
                    <label className="block text-xs font-semibold mb-1 capitalize">
                      {net}
                    </label>
                    <input
                      value={social[net] || ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          socialLinks: { ...social, [net]: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-[#E5DEC9] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Hero Banner Slides</h2>
                <button
                  type="button"
                  onClick={addBannerSlide}
                  className="px-4 py-1.5 rounded-full bg-[#0F3D2E] text-white text-xs font-bold cursor-pointer"
                >
                  + Add Slide
                </button>
              </div>
              {(settings.banners || []).map((b, idx) => (
                <div
                  key={b.id || idx}
                  className="p-4 rounded-2xl border border-[#EFEAE0] bg-[#FAF9F5] grid grid-cols-1 sm:grid-cols-4 gap-3"
                >
                  <input
                    placeholder="Title"
                    value={b.title}
                    onChange={(e) =>
                      updateBannerSlide(idx, { title: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-[#DDD5C4] bg-white text-xs"
                  />
                  <select
                    value={b.mediaType}
                    onChange={(e) =>
                      updateBannerSlide(idx, {
                        mediaType: normalizeMediaType(e.target.value, b.mediaUrl),
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-[#DDD5C4] bg-white text-xs"
                  >
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                    <option value="3d_video">3D Media</option>
                  </select>
                  <input
                    placeholder="Media URL"
                    value={b.mediaUrl}
                    onChange={(e) =>
                      updateBannerSlide(idx, { mediaUrl: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-[#DDD5C4] bg-white text-xs"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={b.isActive}
                        onChange={(e) =>
                          updateBannerSlide(idx, { isActive: e.target.checked })
                        }
                      />
                      Active
                    </label>
                    <button
                      type="button"
                      onClick={() => removeBannerSlide(idx)}
                      className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-3 rounded-full bg-[#0F3D2E] text-white text-xs font-bold cursor-pointer"
            >
              {savingSettings ? "Saving..." : "Save Branding & Banners"}
            </button>
          </form>
        )}

        {tab === "payments" && (
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="bg-white rounded-3xl border border-[#E5DEC9] p-6 space-y-4 max-w-2xl"
          >
            <h2 className="text-base font-bold">Payments &amp; Delivery Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  bKash Number
                </label>
                <input
                  value={settings.bkashNumber || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, bkashNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Nagad Number
                </label>
                <input
                  value={settings.nagadNumber || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, nagadNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Rocket Number
                </label>
                <input
                  value={settings.rocketNumber || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, rocketNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Advance (৳)
                </label>
                <input
                  type="number"
                  value={settings.advancePaymentAmount}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      advancePaymentAmount: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Inside Dhaka (৳)
                </label>
                <input
                  type="number"
                  value={settings.deliveryFeeInsideDhaka}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryFeeInsideDhaka: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Outside Dhaka (৳)
                </label>
                <input
                  type="number"
                  value={settings.deliveryFeeOutsideDhaka}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryFeeOutsideDhaka: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-3 rounded-full bg-[#0F3D2E] text-white text-xs font-bold cursor-pointer"
            >
              {savingSettings ? "Saving..." : "Save Settings"}
            </button>
          </form>
        )}

        {tab === "backup" && (
          <section className="bg-white rounded-3xl border border-[#E5DEC9] p-6 space-y-4 max-w-2xl">
            <h2 className="text-base font-bold">Backup &amp; Export</h2>
            <p className="text-xs text-[#5B6E66]">
              Settings, Products এবং Orders-এর সম্পূর্ণ JSON ব্যাকআপ ফাইল ডাউনলোড করুন।
            </p>
            <button
              type="button"
              onClick={handleExportBackup}
              className="px-5 py-2.5 rounded-full bg-[#0F3D2E] text-white text-xs font-bold cursor-pointer"
            >
              Download JSON Backup
            </button>
          </section>
        )}
      </div>
    </main>
  );
}
