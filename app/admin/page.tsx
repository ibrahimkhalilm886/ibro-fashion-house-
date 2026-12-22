"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SETTINGS,
  OrderRecord,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";

interface BannerSlide {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  buttonText?: string;
  buttonLink?: string;
  mediaType: "image" | "video" | "3d_video";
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
  heroMediaType?: "image" | "video" | "3d_video";
  discountMediaType?: "image" | "video" | "3d_video";
  showHeroBanner?: boolean;
}

type AdminTab = "overview" | "orders" | "products" | "editor" | "settings";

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

function buildInitialSettings(): AdminStoreSettings {
  const base = DEFAULT_SETTINGS as AdminStoreSettings;
  return {
    ...base,
    heroMediaType: base.heroMediaType ?? "image",
    discountMediaType: base.discountMediaType ?? "image",
    footerLogoUrl: base.footerLogoUrl || base.logoUrl || "",
    aboutText:
      base.aboutText ||
      "IBRO Fashion House is a premium fashion brand in Bangladesh, dedicated to bringing you the latest trends with quality and elegance.",
    socialLinks: {
      ...DEFAULT_SOCIAL,
      ...(base.socialLinks || {}),
    },
    banners: Array.isArray(base.banners) ? base.banners : [],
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

  const [settings, setSettings] = useState<AdminStoreSettings>(buildInitialSettings);

  const [products, setProducts] = useState<ProductItem[]>([]);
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
        fetch(`/api/products?includeInactive=1&t=${stamp}`, { cache: "no-store" }).catch(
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
            heroMediaType: incoming.heroMediaType ?? prev.heroMediaType ?? "image",
            discountMediaType:
              incoming.discountMediaType ?? prev.discountMediaType ?? "image",
            socialLinks: {
              ...DEFAULT_SOCIAL,
              ...(incoming.socialLinks || {}),
            },
            banners: Array.isArray(incoming.banners) ? incoming.banners : [],
          }));
        }
      }

      if (pRes?.ok) {
        const pData = await pRes.json();
        if (Array.isArray(pData.products)) setProducts(pData.products);
      }

      if (oRes?.ok) {
        const oData = await oRes.json();
        if (Array.isArray(oData.orders)) setOrders(oData.orders);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("ibro_admin_auth");
      if (saved === "1") {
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
    const file = files[0];
    setUploadingField(targetKey);
    setStatusMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || "মিডিয়া আপলোড ব্যর্থ হয়েছে।");
      }
      const url = String(data.url);
      if (targetKey === "header_logo") {
        setSettings((prev) => ({ ...prev, logoUrl: url }));
      } else if (targetKey === "footer_logo") {
        setSettings((prev) => ({ ...prev, footerLogoUrl: url }));
      } else if (targetKey === "hero_banner") {
        setSettings((prev) => ({ ...prev, heroBannerUrl: url }));
      } else if (targetKey === "product_image") {
        setProductForm((prev) => ({
          ...prev,
          imageUrlsText: prev.imageUrlsText ? `${prev.imageUrlsText}, ${url}` : url,
        }));
      }
      setStatusMsg("✅ মিডিয়া আপলোড সম্পন্ন হয়েছে। Save Settings চাপুন।");
    } catch (err: unknown) {
      setStatusMsg(
        `❌ ${err instanceof Error ? err.message : "Upload failed"}`
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingSettings(true);
    setStatusMsg("");
    try {
      const payload: AdminStoreSettings = {
        ...settings,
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
    } catch (err: unknown) {
      setStatusMsg(
        `❌ ${err instanceof Error ? err.message : "Save failed"}`
      );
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
      method: editingProductId ? "PATCH" : "POST",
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

  const handleDeleteProduct = async (id: string) => {
    const res = await fetch(`/api/products?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setStatusMsg("✅ প্রোডাক্ট ডিলিট হয়েছে।");
      await loadAdminData();
    }
  };

  const handleOrderStatus = async (id: string, status: string) => {
    const res = await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setStatusMsg(`✅ অর্ডার স্ট্যাটাস আপডেট হয়েছে: ${status}`);
      await loadAdminData();
    }
  };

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
          {authError && <p className="text-xs text-red-600 font-semibold">{authError}</p>}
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
  const pendingOrders = orders.filter((o) => o.status === "pending").length;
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
              ["settings", "Payments & Delivery"],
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
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5">
              <div className="text-xs text-[#5B6E66]">Total Orders</div>
              <div className="text-2xl font-bold mt-1">{orders.length}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5">
              <div className="text-xs text-[#5B6E66]">Pending Orders</div>
              <div className="text-2xl font-bold mt-1">{pendingOrders}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5">
              <div className="text-xs text-[#5B6E66]">Gross Order Value</div>
              <div className="text-2xl font-bold mt-1">
                ৳{totalRevenue.toLocaleString("en-BD")}
              </div>
            </div>
          </section>
        )}

        {tab === "orders" && (
          <section className="bg-white rounded-3xl border border-[#E5DEC9] p-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5DEC9]">
                  <th className="py-2 pr-3">Order #</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Payment</th>
                  <th className="py-2 pr-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-[#F3EFE6]">
                    <td className="py-2.5 pr-3 font-bold">{o.order_number}</td>
                    <td className="py-2.5 pr-3">
                      {o.customer_name} ({o.phone})
                    </td>
                    <td className="py-2.5 pr-3 font-bold">৳{o.total}</td>
                    <td className="py-2.5 pr-3">
                      {o.payment_method} · {o.transaction_id}
                    </td>
                    <td className="py-2.5 pr-3">
                      <select
                        value={o.status}
                        onChange={(e) => void handleOrderStatus(o.id, e.target.value)}
                        className="px-2 py-1 rounded-lg border border-[#DDD5C4] bg-[#FAF9F5]"
                      >
                        <option value="pending">pending</option>
                        <option value="confirmed">confirmed</option>
                        <option value="shipped">shipped</option>
                        <option value="delivered">delivered</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
                    setProductForm({ ...productForm, price: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
                <input
                  type="number"
                  placeholder="Compare Price"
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
                    setProductForm({ ...productForm, stock: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <input
                placeholder="Image URLs (comma separated)"
                value={productForm.imageUrlsText}
                onChange={(e) =>
                  setProductForm({ ...productForm, imageUrlsText: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void uploadMedia(e.target.files, "product_image")}
                className="text-[11px]"
              />
              {uploadingField === "product_image" && (
                <div className="text-[11px] text-[#C8A24A]">Uploading...</div>
              )}
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={productForm.active}
                  onChange={(e) =>
                    setProductForm({ ...productForm, active: e.target.checked })
                  }
                />
                Active in Storefront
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
              <h2 className="font-bold text-base">Product Catalog</h2>
              {products.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-[#EFEAE0] bg-[#FAF9F5]"
                >
                  <div>
                    <div className="text-xs font-bold">{p.name}</div>
                    <div className="text-[11px] text-[#5B6E66]">
                      SKU: {p.sku} · ৳{p.price} · Stock: {p.stock}
                    </div>
                  </div>
                  <div className="flex gap-2">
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
                          compare_at_price: p.compare_at_price || p.price,
                          purchase_cost: p.purchase_cost || 0,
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
              <h2 className="text-base font-bold">Brand Logos, About Us &amp; Social Links</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Header Logo URL</label>
                  <input
                    value={settings.logoUrl || ""}
                    onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })}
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
                  <label className="block text-xs font-semibold mb-1">Footer Logo URL</label>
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
                <label className="block text-xs font-semibold mb-1">Footer About Us Text</label>
                <textarea
                  rows={2}
                  value={settings.aboutText || ""}
                  onChange={(e) => setSettings({ ...settings, aboutText: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {(["facebook", "instagram", "tiktok", "youtube", "whatsapp"] as const).map(
                  (net) => (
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
                  )
                )}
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
                  className="p-4 rounded-2xl border border-[#EFEAE0] bg-[#FAF9F5] grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  <input
                    placeholder="Title"
                    value={b.title}
                    onChange={(e) => updateBannerSlide(idx, { title: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-[#DDD5C4] bg-white text-xs"
                  />
                  <input
                    placeholder="Media URL"
                    value={b.mediaUrl}
                    onChange={(e) => updateBannerSlide(idx, { mediaUrl: e.target.value })}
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

        {tab === "settings" && (
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            className="bg-white rounded-3xl border border-[#E5DEC9] p-6 space-y-4 max-w-2xl"
          >
            <h2 className="text-base font-bold">Payments &amp; Delivery Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">bKash Number</label>
                <input
                  value={settings.bkashNumber || ""}
                  onChange={(e) => setSettings({ ...settings, bkashNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Nagad Number</label>
                <input
                  value={settings.nagadNumber || ""}
                  onChange={(e) => setSettings({ ...settings, nagadNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Rocket Number</label>
                <input
                  value={settings.rocketNumber || ""}
                  onChange={(e) => setSettings({ ...settings, rocketNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF9F5] text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Advance (৳)</label>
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
                <label className="block text-xs font-semibold mb-1">Inside Dhaka (৳)</label>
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
                <label className="block text-xs font-semibold mb-1">Outside Dhaka (৳)</label>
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
      </div>
    </main>
  );
}
