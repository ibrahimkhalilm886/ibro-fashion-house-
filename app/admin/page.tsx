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

interface ExtendedStoreSettings
  extends Omit<StoreSettings, "heroMediaType" | "discountMediaType"> {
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

interface CustomerRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  address?: string;
  role?: string;
  can_order?: boolean;
  can_review?: boolean;
}

interface ReviewRow {
  id: string;
  product_id: string;
  customer_id: string;
  rating: number;
  comment: string;
  created_at: string;
}

type AdminTab = "overview" | "orders" | "products" | "customers" | "reviews" | "settings";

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

export default function AdminPage() {
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState("");

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [settings, setSettings] = useState<ExtendedStoreSettings>(
    DEFAULT_SETTINGS as ExtendedStoreSettings
  );

  // Order filters
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");

  // New Product form
  const [pName, setPName] = useState("");
  const [pSku, setPSku] = useState("");
  const [pGender, setPGender] = useState<"Women" | "Men" | "Kids" | "Unisex">("Men");
  const [pCategory, setPCategory] = useState("Shirts");
  const [pPrice, setPPrice] = useState("1290");
  const [pComparePrice, setPComparePrice] = useState("");
  const [pStock, setPStock] = useState("20");
  const [pSizes, setPSizes] = useState("M, L, XL");
  const [pColors, setPColors] = useState("Black, Olive");
  const [pImageUrl, setPImageUrl] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);

  const [savingSettings, setSavingSettings] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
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
      const saved = sessionStorage.getItem("ibro_admin_unlocked");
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
    const expected = process.env.NEXT_PUBLIC_ADMIN_PASSCODE || "IBRO2026";
    if (passcodeInput.trim() === expected) {
      setAdminUnlocked(true);
      try {
        sessionStorage.setItem("ibro_admin_unlocked", "1");
      } catch {
        // ignore
      }
      void loadAllAdminData();
    } else {
      setAuthError("ভুল Admin Passcode।");
    }
  };

  const metrics = useMemo(() => {
    const totalOrders = orders.length;
    const revenue = orders.reduce((s, o: any) => s + toNum(o?.total, 0), 0);
    const advanceCollected = orders.reduce((s, o: any) => s + toNum(o?.advance_amount, 0), 0);
    const activeProducts = products.filter((p) => Boolean(p.active)).length;
    const lowStock = products.filter((p) => toNum(p.stock, 0) <= 5).length;
    return { totalOrders, revenue, advanceCollected, activeProducts, lowStock };
  }, [orders, products]);

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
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
  }, [orders, orderQuery, orderStatusFilter]);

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

    if (res?.ok) {
      notify(`Order status updated → ${nextStatus}`);
    } else {
      const supabase = getSupabaseClient();
      if (supabase) {
        await supabase.from("orders").update({ order_status: nextStatus }).eq("id", orderId);
      }
      notify(`Status updated locally → ${nextStatus}`);
    }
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
        image_urls: pImageUrl.trim() ? [pImageUrl.trim()] : [],
        active: true,
      };
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to add product");
      const data = await res.json();
      if (data?.product) {
        setProducts((prev) => [data.product, ...prev]);
      } else {
        await loadAllAdminData();
      }
      setPName("");
      setPSku("");
      setPComparePrice("");
      setPImageUrl("");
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
    notify(nextActive ? "Product published" : "Product hidden");
  };

  const handleDeleteProduct = async (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    await fetch(`/api/products?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    notify("Product removed");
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
    notify(`${cust.full_name}: ${field} updated`);
  };

  const handleDeleteReview = async (id: string) => {
    setReviews((prev) => prev.filter((r) => r.id !== id));
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("product_reviews").delete().eq("id", id);
    }
    notify("Review deleted");
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) throw new Error("Failed");
      notify("Store settings saved!");
    } catch {
      notify("Settings save করতে সমস্যা হয়েছে।");
    } finally {
      setSavingSettings(false);
    }
  };

  if (!adminUnlocked) {
    return (
      <main className="min-h-screen bg-[#FCF9F7] text-[#26211F] flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="bg-white border border-[#EFE6DF] rounded-3xl p-8 max-w-sm w-full shadow-sm space-y-4"
        >
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#9E6B6B] font-semibold">
            IBRO FASHION HOUSE
          </p>
          <h1 className="font-serif text-2xl font-semibold">Admin Hub Login</h1>
          <div className="relative">
            <input
              type={showPasscode ? "text" : "password"}
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Enter Admin Passcode"
              className="w-full px-4 py-3 pr-12 rounded-xl border border-[#DFD1C7] bg-[#FCF9F7] text-sm outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPasscode((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs cursor-pointer"
            >
              {showPasscode ? "🙈" : "👁️"}
            </button>
          </div>
          {authError && <p className="text-xs text-red-600 font-medium">{authError}</p>}
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer"
          >
            Unlock Admin Dashboard
          </button>
          <div className="text-center">
            <Link href="/" className="text-xs text-[#6E6058] underline">
              ← Back to Storefront
            </Link>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FCF9F7] text-[#26211F]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#EFE6DF]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-serif text-xl font-semibold">IBRO Admin</span>
            {toast && (
              <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                {toast}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              className="px-3.5 py-1.5 rounded-full border border-[#DFD1C7] bg-[#FCF9F7] text-xs font-semibold cursor-pointer"
            >
              {loading ? "Syncing..." : "↻ Refresh"}
            </button>
            <Link
              href="/"
              className="px-3.5 py-1.5 rounded-full bg-[#26211F] text-white text-xs font-semibold no-underline"
            >
              Storefront →
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="flex flex-wrap gap-2 bg-[#F6EFEA] p-2 rounded-2xl border border-[#EFE6DF]">
          {(
            [
              { key: "overview", label: "Overview" },
              { key: "orders", label: `Orders (${orders.length})` },
              { key: "products", label: `Products (${products.length})` },
              { key: "customers", label: `Customers (${customers.length})` },
              { key: "reviews", label: `Reviews (${reviews.length})` },
              { key: "settings", label: "Store Settings" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                activeTab === tab.key
                  ? "bg-white text-[#26211F] border border-[#DFD1C7]"
                  : "text-[#6E6058]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "overview" && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#EFE6DF] rounded-2xl p-5">
              <div className="text-xs text-[#7E7068]">Total Orders</div>
              <div className="text-2xl font-bold mt-1">{metrics.totalOrders}</div>
            </div>
            <div className="bg-white border border-[#EFE6DF] rounded-2xl p-5">
              <div className="text-xs text-[#7E7068]">Gross Sales</div>
              <div className="text-2xl font-bold mt-1">৳{metrics.revenue.toLocaleString("en-BD")}</div>
            </div>
            <div className="bg-white border border-[#EFE6DF] rounded-2xl p-5">
              <div className="text-xs text-[#7E7068]">Advance Collected</div>
              <div className="text-2xl font-bold mt-1">৳{metrics.advanceCollected.toLocaleString("en-BD")}</div>
            </div>
            <div className="bg-white border border-[#EFE6DF] rounded-2xl p-5">
              <div className="text-xs text-[#7E7068]">Active Products</div>
              <div className="text-2xl font-bold mt-1">{metrics.activeProducts}</div>
            </div>
            <div className="bg-white border border-[#EFE6DF] rounded-2xl p-5">
              <div className="text-xs text-[#7E7068]">Low Stock (≤5)</div>
              <div className="text-2xl font-bold mt-1 text-red-700">{metrics.lowStock}</div>
            </div>
          </section>
        )}

        {activeTab === "orders" && (
          <section className="bg-white border border-[#EFE6DF] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap gap-3 justify-between">
              <input
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="Search order #, phone, name, TrxID..."
                className="px-4 py-2 rounded-xl border border-[#DFD1C7] bg-[#FCF9F7] text-xs w-72"
              />
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white text-xs"
              >
                <option value="All">All Statuses</option>
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#EFE6DF] text-[#7E7068]">
                    <th className="py-2.5 pr-3">Order</th>
                    <th className="py-2.5 pr-3">Customer</th>
                    <th className="py-2.5 pr-3">Payment</th>
                    <th className="py-2.5 pr-3">Total</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((o: any) => (
                    <tr key={o.id || o.order_number} className="border-b border-[#F5EFEA]">
                      <td className="py-3 pr-3 font-semibold">{o.order_number}</td>
                      <td className="py-3 pr-3">
                        <div>{o.customer_name}</div>
                        <div className="text-[#7E7068]">{o.phone}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div>{o.payment_method} · ৳{toNum(o.advance_amount, 0)}</div>
                        <div className="text-[#7E7068]">{o.transaction_id}</div>
                      </td>
                      <td className="py-3 pr-3 font-semibold">৳{toNum(o.total, 0).toLocaleString("en-BD")}</td>
                      <td className="py-3">
                        <select
                          value={o.order_status || o.status || "Order Placed"}
                          onChange={(e) => void handleUpdateOrderStatus(String(o.id), e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#DFD1C7] bg-[#FCF9F7] text-xs"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === "products" && (
          <section className="space-y-5">
            <form
              onSubmit={handleCreateProduct}
              className="bg-white border border-[#EFE6DF] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Product Name *" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <input value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="SKU / ID" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <select value={pGender} onChange={(e) => setPGender(e.target.value as any)} className="px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white text-xs">
                <option value="Men">Men</option>
                <option value="Women">Women</option>
                <option value="Kids">Kids</option>
                <option value="Unisex">Unisex</option>
              </select>
              <input value={pCategory} onChange={(e) => setPCategory(e.target.value)} placeholder="Category" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <input required type="number" value={pPrice} onChange={(e) => setPPrice(e.target.value)} placeholder="Price (৳) *" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <input type="number" value={pComparePrice} onChange={(e) => setPComparePrice(e.target.value)} placeholder="Compare Price (৳)" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <input required type="number" value={pStock} onChange={(e) => setPStock(e.target.value)} placeholder="Stock *" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <input value={pImageUrl} onChange={(e) => setPImageUrl(e.target.value)} placeholder="Image URL" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <input value={pSizes} onChange={(e) => setPSizes(e.target.value)} placeholder="Sizes (M, L, XL)" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <input value={pColors} onChange={(e) => setPColors(e.target.value)} placeholder="Colors (Black, Olive)" className="px-3 py-2 rounded-xl border border-[#DFD1C7] text-xs" />
              <button
                type="submit"
                disabled={savingProduct}
                className="lg:col-span-2 py-2.5 rounded-xl bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer"
              >
                {savingProduct ? "Saving..." : "+ Add Product"}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {products.map((p) => (
                <article key={p.id} className="bg-white border border-[#EFE6DF] rounded-2xl p-4 space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="font-semibold text-sm">{p.name}</div>
                      <div className="text-[11px] text-[#7E7068]">SKU: {p.sku} · Stock: {p.stock}</div>
                    </div>
                    <span className="text-xs font-bold">৳{toNum(p.price, 0).toLocaleString("en-BD")}</span>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleProductActive(p)}
                      className="flex-1 py-1.5 rounded-lg border border-[#DFD1C7] text-[11px] font-semibold cursor-pointer"
                    >
                      {p.active ? "Active" : "Hidden"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(p.id)}
                      className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {activeTab === "customers" && (
          <section className="bg-white border border-[#EFE6DF] rounded-2xl p-5 space-y-3">
            {customers.map((c) => (
              <div key={c.id} className="flex flex-wrap justify-between items-center gap-3 p-3 rounded-xl bg-[#FCF9F7] border border-[#EFE6DF] text-xs">
                <div>
                  <div className="font-semibold">{c.full_name}</div>
                  <div className="text-[#7E7068]">{c.phone} · {c.email}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleCustomerPerm(c, "can_order")}
                    className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                      c.can_order === false ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    Order: {c.can_order === false ? "OFF" : "ON"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleCustomerPerm(c, "can_review")}
                    className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                      c.can_review === false ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    Review: {c.can_review === false ? "OFF" : "ON"}
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {activeTab === "reviews" && (
          <section className="bg-white border border-[#EFE6DF] rounded-2xl p-5 space-y-3">
            {reviews.length === 0 ? (
              <p className="text-xs text-[#7E7068]">No reviews yet.</p>
            ) : (
              reviews.map((r) => (
                <div key={r.id} className="flex justify-between items-start gap-3 p-3 rounded-xl bg-[#FCF9F7] border border-[#EFE6DF] text-xs">
                  <div>
                    <div className="font-semibold">{r.rating} ★ · Product: {r.product_id}</div>
                    <p className="mt-1 text-[#4B413C]">{r.comment || "—"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteReview(r.id)}
                    className="px-3 py-1 rounded-lg bg-red-50 text-red-700 font-semibold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ))
            )}
          </section>
        )}

        {activeTab === "settings" && (
          <form onSubmit={handleSaveSettings} className="bg-white border border-[#EFE6DF] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Site Name</label>
              <input value={settings.siteName || ""} onChange={(e) => setSettings((s) => ({ ...s, siteName: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">WhatsApp Number</label>
              <input value={settings.whatsappNumber || ""} onChange={(e) => setSettings((s) => ({ ...s, whatsappNumber: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">bKash Number</label>
              <input value={settings.bkashNumber || ""} onChange={(e) => setSettings((s) => ({ ...s, bkashNumber: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Nagad Number</label>
              <input value={settings.nagadNumber || ""} onChange={(e) => setSettings((s) => ({ ...s, nagadNumber: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Inside Dhaka Delivery Fee (৳)</label>
              <input type="number" value={toNum(settings.deliveryFeeInsideDhaka, 60)} onChange={(e) => setSettings((s) => ({ ...s, deliveryFeeInsideDhaka: toNum(e.target.value, 60) }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Outside Dhaka Delivery Fee (৳)</label>
              <input type="number" value={toNum(settings.deliveryFeeOutsideDhaka, 120)} onChange={(e) => setSettings((s) => ({ ...s, deliveryFeeOutsideDhaka: toNum(e.target.value, 120) }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Advance Payment Amount (৳)</label>
              <input type="number" value={toNum(settings.advancePaymentAmount, 150)} onChange={(e) => setSettings((s) => ({ ...s, advancePaymentAmount: toNum(e.target.value, 150) }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Banner URL</label>
              <input value={settings.heroBannerUrl || ""} onChange={(e) => setSettings((s) => ({ ...s, heroBannerUrl: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7]" />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-6 py-2.5 rounded-full bg-[#9E6B6B] text-white font-semibold cursor-pointer"
              >
                {savingSettings ? "Saving..." : "Save Store Settings"}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
