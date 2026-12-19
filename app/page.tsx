"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number?: string;
  whatsapp_verified?: boolean;
  avatar_url?: string;
  address?: string;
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

const SERIAL_CATEGORIES = [
  { name: "Men's Fashion", filterKey: "Men" },
  { name: "Women's Fashion", filterKey: "Women" },
  { name: "Fashion Essentials", filterKey: "Essentials" },
  { name: "Jeans & Pants", filterKey: "Pants" },
  { name: "Hoodies & Sweatshirts", filterKey: "Hoodie" },
  { name: "Kids Fashion", filterKey: "Kids" },
  { name: "Accessories", filterKey: "Accessories" },
  { name: "Special Offers", filterKey: "Offers" },
];

function withCacheBust(url: string, versionKey?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const v = versionKey ?? Date.now();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(v))}`;
}

export default function Home() {
  const [loadingStore, setLoadingStore] = useState(true);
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

  const [currentUser, setCurrentUser] = useState<CustomerProfile | null>(null);
  const [userOrdersCount, setUserOrdersCount] = useState<number>(0);
  const [reviews, setReviews] = useState<ProductReview[]>([]);

  // Checkout states (আগের মতোই সব ফিল্ড)
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryZone, setDeliveryZone] = useState<"inside" | "outside">("inside");
  const [paymentMethod, setPaymentMethod] = useState<"bKash" | "Nagad" | "Rocket">("bKash");
  const [senderNumber, setSenderNumber] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{
    orderNumber: string;
    total: number;
    advance: number;
    items: OrderItem[];
    customerName: string;
    phone: string;
    address: string;
    paymentMethod: string;
    senderNumber: string;
    transactionId: string;
  } | null>(null);
  const [orderError, setOrderError] = useState("");

  const navy = settings.primaryColor || "#0F2537";
  const gold = "#D4AF37";
  const creamBg = "#FAF7F2";

  useEffect(() => {
    let active = true;
    async function loadStoreData() {
      const stamp = Date.now();
      try {
        const localWishlist = localStorage.getItem("ibro_wishlist");
        if (localWishlist && active) setWishlist(JSON.parse(localWishlist));

        const localSession = localStorage.getItem("ibro_active_customer");
        if (localSession && active) {
          const parsed = JSON.parse(localSession) as CustomerProfile;
          setCurrentUser(parsed);
          setCustomerName(parsed.full_name || "");
          setPhone(parsed.phone || "");
          setAddress(parsed.address || "");
        }
      } catch {
        // ignore
      }

      try {
        const [sRes, pRes] = await Promise.all([
          fetch(`/api/settings?t=${stamp}`, { cache: "no-store" }).catch(() => null),
          fetch(`/api/products?t=${stamp}`, { cache: "no-store" }).catch(() => null),
        ]);

        if (sRes && sRes.ok && active) {
          const sData = await sRes.json();
          if (sData.settings) {
            setSettings({ ...DEFAULT_SETTINGS, ...sData.settings });
          }
        }

        if (pRes && pRes.ok && active) {
          const pData = await pRes.json();
          if (pData.configured && Array.isArray(pData.products)) {
            setProducts(pData.products.filter((item: ProductItem) => Boolean(item.active)));
          }
        }

        const supabase = getSupabaseClient();
        if (supabase && active) {
          const { data: reviewRows } = await supabase
            .from("product_reviews")
            .select(
              "id, product_id, customer_id, rating, comment, created_at, customer_profiles(full_name, email, phone)"
            )
            .order("created_at", { ascending: false });

          if (Array.isArray(reviewRows)) {
            setReviews(
              reviewRows.map((r: any) => ({
                id: r.id,
                product_id: r.product_id,
                customer_id: r.customer_id,
                customer_name: r.customer_profiles?.full_name || "Customer",
                customer_email: r.customer_profiles?.email || "",
                customer_phone: r.customer_profiles?.phone || "",
                rating: Number(r.rating || 5),
                comment: r.comment || "",
                created_at: r.created_at,
              }))
            );
          }
        }
        setDataVersion(stamp);
      } finally {
        if (active) setLoadingStore(false);
      }
    }
    loadStoreData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setUserOrdersCount(0);
      return;
    }
    fetch(`/api/orders?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!Array.isArray(d?.orders)) return;
        const count = d.orders.filter(
          (o: OrderRecord) =>
            o.phone === currentUser.phone ||
            (o.customer_email &&
              o.customer_email.toLowerCase() === currentUser.email.toLowerCase())
        ).length;
        setUserOrdersCount(count);
      })
      .catch(() => null);
  }, [currentUser, orderSuccess]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      fetch("/api/search-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      }).catch(() => null);
    }, 600);
    return () => clearTimeout(timer);
  }, [search]);

  const activeProducts = products.filter((p) => Boolean(p.active));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const matchesFilter =
        filter === "All" ||
        (filter === "Offers"
          ? Boolean(p.compare_at_price && p.compare_at_price > p.price)
          : p.gender.toLowerCase() === filter.toLowerCase() ||
            p.category.toLowerCase().includes(filter.toLowerCase()) ||
            p.name.toLowerCase().includes(filter.toLowerCase()));
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [activeProducts, filter, search]);

  const getProductSelection = (p: ProductItem) =>
    selectedVariants[p.id] || {
      size: p.sizes?.[0] || "M",
      color: p.colors?.[0] || "Default",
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

  const getProductRatingStats = (productId: string) => {
    const pReviews = reviews.filter((r) => r.product_id === productId);
    if (pReviews.length === 0) return { avg: 5.0, count: 0 };
    const sum = pReviews.reduce((acc, item) => acc + Number(item.rating || 5), 0);
    return { avg: Number((sum / pReviews.length).toFixed(1)), count: pReviews.length };
  };

  const addToBag = (p: ProductItem) => {
    if (!p.active || p.stock <= 0) return;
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
    setOrderError("");
    setOrderSuccess(null);
    setCheckoutOpen(true);
  };

  const updateQty = (index: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      next[index].quantity += delta;
      if (next[index].quantity <= 0) next.splice(index, 1);
      return next;
    });
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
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

  const merchantNumber =
    paymentMethod === "bKash"
      ? settings.bkashNumber
      : paymentMethod === "Nagad"
      ? settings.nagadNumber
      : settings.rocketNumber;

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError("");
    if (
      cart.length === 0 ||
      !customerName.trim() ||
      !phone.trim() ||
      !address.trim() ||
      !senderNumber.trim() ||
      !transactionId.trim()
    ) {
      setOrderError("কাস্টমারের নাম, ফোন, ঠিকানা, Sender Number এবং Transaction ID দিন।");
      return;
    }

    setSubmitting(true);
    try {
      const snapshotItems = [...cart];
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          phone: phone.trim(),
          customer_email: currentUser?.email || "",
          customer_id: currentUser?.id || "",
          delivery_address: address.trim(),
          items: snapshotItems,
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

      setOrderSuccess({
        orderNumber: data.order.order_number,
        total: grandTotal,
        advance: requiredAdvance,
        items: snapshotItems,
        customerName: customerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        paymentMethod,
        senderNumber: senderNumber.trim(),
        transactionId: transactionId.trim().toUpperCase(),
      });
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
  const isHeroVideo =
    (settings as any).heroMediaType === "video" ||
    /\.(mp4|webm|ogg)(\?|$)/i.test(settings.heroBannerUrl || "");

  return (
    <main className="min-h-screen" style={{ backgroundColor: creamBg, color: navy }}>
      {/* Top Bar */}
      <div style={{ backgroundColor: navy }} className="text-white text-[11px] py-2 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <span>🚚 Fast Delivery Across Bangladesh</span>
            <span>🔒 Advance Mobile Banking</span>
            <span>↺ Easy Return</span>
          </div>
          <span style={{ color: gold }} className="font-medium">
            {settings.tagline || `Welcome to ${settings.siteName}`}
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E6DFD3]">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-20 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            {settings.logoUrl ? (
              <img
                src={withCacheBust(settings.logoUrl, dataVersion)}
                alt={settings.siteName}
                className="h-10 w-auto object-contain"
              />
            ) : (
              <div>
                <span className="font-serif text-2xl font-bold" style={{ color: navy }}>
                  {settings.siteName}
                </span>
                <span className="block text-[9px] tracking-[0.22em] uppercase" style={{ color: gold }}>
                  {settings.siteSubName || "FASHION HOUSE"}
                </span>
              </div>
            )}
          </Link>

          <div className="hidden md:flex items-center flex-1 max-w-md bg-[#FAF7F2] border border-[#DDD4C5] rounded-full overflow-hidden">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Name, Product ID or Category..."
              className="flex-1 bg-transparent px-4 py-2 text-xs outline-none"
            />
            <button
              type="button"
              onClick={() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })}
              style={{ backgroundColor: navy }}
              className="px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Search →
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/account"
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#DDD4C5] bg-white text-xs font-semibold"
            >
              {currentUser?.avatar_url ? (
                <img
                  src={withCacheBust(currentUser.avatar_url, dataVersion)}
                  alt={currentUser.full_name}
                  className="w-6 h-6 rounded-full object-cover border border-[#D4AF37]"
                />
              ) : (
                <span>👤</span>
              )}
              <span>{currentUser ? currentUser.full_name.split(" ")[0] : "My Account"}</span>
              {currentUser && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FAF7F2] text-[10px] border border-[#E6DFD3]">
                  {userOrdersCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              style={{ backgroundColor: navy }}
              className="px-4 py-2 rounded-full text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
            >
              <span>🛍 Bag</span>
              <span
                style={{ backgroundColor: gold, color: navy }}
                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
              >
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      {(settings as any).showHeroBanner !== false && settings.heroBannerUrl && (
        <section className="max-w-7xl mx-auto px-4 md:px-6 pt-5">
          <div
            className="relative rounded-3xl overflow-hidden min-h-[360px] md:min-h-[430px] flex items-center"
            style={{ backgroundColor: settings.accentBgColor || navy }}
          >
            {isHeroVideo ? (
              <video
                src={withCacheBust(settings.heroBannerUrl, dataVersion)}
                autoPlay
                loop
                muted
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-75"
              />
            ) : (
              <img
                src={withCacheBust(settings.heroBannerUrl, dataVersion)}
                alt={settings.siteName}
                className="absolute inset-0 w-full h-full object-cover opacity-75"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0F2537]/95 via-[#0F2537]/70 to-transparent" />
            <div className="relative z-10 p-8 md:p-14 max-w-xl text-white">
              <p className="text-xs tracking-[0.22em] uppercase font-semibold" style={{ color: gold }}>
                — {settings.heroBadge || "NEW COLLECTION"}
              </p>
              <h1 className="font-serif text-4xl md:text-6xl leading-tight mt-2">
                {settings.heroTitleLine1}{" "}
                <span className="italic" style={{ color: gold }}>
                  {settings.heroTitleItalic}
                </span>
              </h1>
              <p className="mt-3 text-xs md:text-sm text-gray-200">{settings.heroDescription}</p>
              <a
                href="#shop"
                style={{ backgroundColor: gold, color: navy }}
                className="mt-6 inline-block px-7 py-3 rounded-full text-xs md:text-sm font-bold"
              >
                Shop Now →
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Serial Categories */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 pt-7 pb-2">
        <div className="flex items-center gap-2.5 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setFilter("All")}
            style={filter === "All" ? { backgroundColor: navy, color: "#FFF" } : undefined}
            className={`px-4 py-2 rounded-full text-xs font-semibold shrink-0 cursor-pointer border ${
              filter === "All" ? "border-[#0F2537]" : "bg-white border-[#E6DFD3]"
            }`}
          >
            0. All
          </button>
          {SERIAL_CATEGORIES.map((cat, index) => {
            const active = filter === cat.filterKey;
            return (
              <button
                type="button"
                key={cat.name}
                onClick={() => {
                  setFilter(cat.filterKey);
                  document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
                }}
                style={active ? { backgroundColor: navy, color: "#FFF" } : undefined}
                className={`px-4 py-2 rounded-full text-xs font-semibold shrink-0 cursor-pointer border ${
                  active ? "border-[#0F2537]" : "bg-white border-[#E6DFD3] hover:border-[#D4AF37]"
                }`}
              >
                {index + 1}. {cat.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Products */}
      <section id="shop" className="max-w-7xl mx-auto px-4 md:px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="font-serif text-2xl md:text-3xl font-semibold">Our Collection</h2>
            <p className="text-xs text-[#6E828B]">
              {filter === "All" ? "All Categories" : `Category: ${filter}`} · {shown.length} items
            </p>
          </div>
          <div className="flex md:hidden w-full">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Name, Product ID or Category..."
              className="w-full px-4 py-2 rounded-full border border-[#DDD4C5] bg-white text-xs"
            />
          </div>
        </div>

        {loadingStore ? (
          <p className="text-sm text-[#6E828B] py-12 text-center">Loading products...</p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-[#6E828B] py-12 text-center">কোনো প্রোডাক্ট পাওয়া যায়নি।</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {shown.map((p) => {
              const sel = getProductSelection(p);
              const ratingInfo = getProductRatingStats(p.id);
              const hasDiscount = p.compare_at_price && p.compare_at_price > p.price;
              const discountPct = hasDiscount
                ? Math.round((((p.compare_at_price as number) - p.price) / (p.compare_at_price as number)) * 100)
                : 0;
              const productHref = `/product/${p.slug || p.id}`;

              return (
                <article
                  key={p.id}
                  className="bg-white rounded-2xl border border-[#E6DFD3] overflow-hidden flex flex-col justify-between shadow-2xs"
                >
                  <div>
                    <div className="relative aspect-[3/4] bg-[#FAF7F2]">
                      <Link href={productHref} className="block w-full h-full">
                        {p.image_urls?.[0] && (
                          <img
                            src={withCacheBust(p.image_urls[0], dataVersion)}
                            alt={p.name}
                            className="w-full h-full object-cover hover:scale-105 transition duration-300"
                          />
                        )}
                      </Link>
                      {hasDiscount ? (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-red-600 text-white text-[10px] font-bold">
                          -{discountPct}%
                        </span>
                      ) : (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-emerald-700 text-white text-[10px] font-bold">
                          New
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 shadow text-sm flex items-center justify-center cursor-pointer"
                      >
                        {wishlist.includes(p.id) ? "❤️" : "🤍"}
                      </button>
                    </div>

                    <div className="p-4 space-y-1.5">
                      <div className="text-[10px] text-[#6E828B]">
                        ID: <strong>{p.sku}</strong> · {p.category}
                      </div>
                      <Link
                        href={productHref}
                        className="block font-serif text-base font-semibold hover:underline truncate"
                      >
                        {p.name}
                      </Link>
                      <div className="text-[11px] font-semibold" style={{ color: gold }}>
                        {"★".repeat(Math.round(ratingInfo.avg))} {ratingInfo.avg}{" "}
                        <span className="text-[#6E828B] font-normal">({ratingInfo.count})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <strong className="text-base">৳{Number(p.price).toLocaleString("en-BD")}</strong>
                        {hasDiscount && (
                          <span className="text-xs text-gray-400 line-through">
                            ৳{Number(p.compare_at_price).toLocaleString("en-BD")}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1 pt-1">
                        {(p.sizes || ["M"]).map((sz) => (
                          <button
                            type="button"
                            key={sz}
                            onClick={() =>
                              setSelectedVariants((prev) => ({
                                ...prev,
                                [p.id]: { ...sel, size: sz },
                              }))
                            }
                            style={sel.size === sz ? { backgroundColor: navy, color: "#FFF" } : undefined}
                            className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                              sel.size === sz ? "border-[#0F2537]" : "bg-[#FAF7F2] border-[#E6DFD3]"
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => addToBag(p)}
                      style={{ backgroundColor: navy }}
                      className="flex-1 py-2.5 rounded-full text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {p.stock <= 0 ? "Out of Stock" : "Add to Cart"}
                    </button>
                    <Link
                      href={productHref}
                      className="px-3 py-2.5 rounded-full border border-[#DDD4C5] text-[11px] font-semibold"
                    >
                      View
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Shopping Bag & Advance Payment Drawer */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" onClick={() => setCheckoutOpen(false)}>
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#E6DFD3] pb-3">
              <h2 className="font-serif text-xl font-bold">Shopping Bag &amp; Checkout</h2>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="text-sm font-bold cursor-pointer">
                ✕
              </button>
            </div>

            {orderSuccess ? (
              <div className="mt-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs space-y-2">
                <p className="font-bold text-emerald-800">
                  ✅ অর্ডার সফলভাবে জমা হয়েছে! ({orderSuccess.orderNumber})
                </p>
                <div>Customer: <strong>{orderSuccess.customerName}</strong> ({orderSuccess.phone})</div>
                <div>Address: {orderSuccess.address}</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {orderSuccess.items.map((it, i) => (
                    <li key={i}>
                      {it.name} [ID: {it.sku}] — {it.size}, {it.color} × {it.quantity}
                    </li>
                  ))}
                </ul>
                <div>
                  {orderSuccess.paymentMethod} Advance: <strong>৳{orderSuccess.advance}</strong> · TrxID:{" "}
                  <strong>{orderSuccess.transactionId}</strong>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOrderSubmit} className="mt-4 space-y-3">
                <div className="space-y-2 border-b border-[#E6DFD3] pb-3">
                  {cart.length === 0 ? (
                    <p className="text-xs text-gray-500">আপনার ব্যাগ খালি।</p>
                  ) : (
                    cart.map((item, idx) => (
                      <div
                        key={`${item.productId}-${item.size}-${item.color}`}
                        className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs space-y-1"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <strong>{item.name}</strong>
                            <div className="text-[10px] text-[#6E828B]">
                              Product ID: <strong>{item.sku}</strong> · Size: {item.size} · Color: {item.color}
                            </div>
                          </div>
                          <span className="font-bold">৳{item.price * item.quantity}</span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button type="button" onClick={() => updateQty(idx, -1)} className="px-2 py-0.5 rounded border bg-white cursor-pointer">
                            -
                          </button>
                          <span className="font-semibold">{item.quantity}</span>
                          <button type="button" onClick={() => updateQty(idx, 1)} className="px-2 py-0.5 rounded border bg-white cursor-pointer">
                            +
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1">কাস্টমারের নাম *</label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full p-2.5 rounded-xl border border-[#DDD4C5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">মোবাইল নম্বর *</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full p-2.5 rounded-xl border border-[#DDD4C5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">ডেলিভারি জোন</label>
                  <select
                    value={deliveryZone}
                    onChange={(e) => setDeliveryZone(e.target.value as "inside" | "outside")}
                    className="w-full p-2.5 rounded-xl border border-[#DDD4C5] text-sm bg-white"
                  >
                    <option value="inside">ঢাকার ভিতরে (৳{settings.deliveryFeeInsideDhaka})</option>
                    <option value="outside">ঢাকার বাইরে (৳{settings.deliveryFeeOutsideDhaka})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">সম্পূর্ণ ঠিকানা *</label>
                  <textarea
                    required
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House, Road, Area, District"
                    className="w-full p-2.5 rounded-xl border border-[#DDD4C5] text-sm"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] text-xs space-y-2">
                  <div className="font-bold">অগ্রিম পেমেন্ট (bKash / Nagad / Rocket)</div>
                  <p className="text-[11px] text-[#5A6F78]">
                    {settings.advancePaymentNote || "অর্ডার কনফার্ম করতে নির্ধারিত অগ্রিম বিকাশ/নগদ/রকেটে পাঠান।"}
                  </p>
                  <div className="flex gap-2">
                    {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => setPaymentMethod(m)}
                        style={paymentMethod === m ? { backgroundColor: navy, color: "#FFF" } : undefined}
                        className={`px-3 py-1 rounded-lg border cursor-pointer ${
                          paymentMethod === m ? "border-[#0F2537]" : "bg-white border-[#DDD4C5]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div>
                    {paymentMethod} Number: <strong>{merchantNumber}</strong> · Advance: <strong>৳{requiredAdvance}</strong>
                  </div>
                  <input
                    required
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="Sender Number (যে নম্বর থেকে টাকা পাঠিয়েছেন)"
                    className="w-full p-2 rounded-lg border bg-white text-sm"
                  />
                  <input
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="Transaction ID (TrxID)"
                    className="w-full p-2 rounded-lg border bg-white text-sm"
                  />
                </div>

                <div className="text-xs flex justify-between font-bold pt-1">
                  <span>Subtotal: ৳{subtotal} + Delivery: ৳{deliveryFee}</span>
                  <span>Total: ৳{grandTotal}</span>
                </div>

                {orderError && <p className="text-xs text-red-600 font-semibold">{orderError}</p>}

                <button
                  type="submit"
                  disabled={submitting || cart.length === 0}
                  style={{ backgroundColor: navy }}
                  className="w-full py-3 rounded-full text-white text-xs font-bold cursor-pointer disabled:opacity-50"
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

      <a
        href={`https://wa.me/${cleanWhatsapp}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-full bg-[#25D366] text-white text-xs font-semibold shadow-lg"
      >
        💬 WhatsApp Support
      </a>
    </main>
  );
}
