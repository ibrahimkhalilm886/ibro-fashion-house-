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

type OrderWithEmail = OrderRecord & {
  customer_email?: string;
  customer_id?: string;
};

const CATEGORY_STRIP = [
  { name: "Men's Fashion", filterKey: "Men", icon: "👔" },
  { name: "Women's Fashion", filterKey: "Women", icon: "👗" },
  { name: "Fashion Essentials", filterKey: "Essentials", icon: "🧥" },
  { name: "Jeans & Pants", filterKey: "Pants", icon: "👖" },
  { name: "Hoodies & Sweatshirts", filterKey: "Hoodie", icon: "🧶" },
  { name: "Kids Fashion", filterKey: "Kids", icon: "🧒" },
  { name: "Accessories", filterKey: "Accessories", icon: "🧢" },
  { name: "Special Offers", filterKey: "Offers", icon: "🎁" },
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
  const [heroSlide, setHeroSlide] = useState(0);

  const [currentUser, setCurrentUser] = useState<CustomerProfile | null>(null);
  const [userOrdersCount, setUserOrdersCount] = useState<number>(0);
  const [reviews, setReviews] = useState<ProductReview[]>([]);

  // Checkout states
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
    const linkId = "ibro-store-fonts";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Hind+Siliguri:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400;1,600&display=swap";
      document.head.appendChild(link);
    }
  }, []);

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
        const userEmail = (currentUser.email || "").toLowerCase();
        const count = (d.orders as OrderWithEmail[]).filter((o) => {
          const orderEmail = String(o.customer_email || "").toLowerCase();
          return (
            o.phone === currentUser.phone ||
            (Boolean(userEmail) && orderEmail === userEmail) ||
            (Boolean(currentUser.id) && o.customer_id === currentUser.id)
          );
        }).length;
        setUserOrdersCount(count);
      })
      .catch(() => null);
  }, [currentUser, orderSuccess]);

  // Search Analytics Log (600ms debounce)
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
      setOrderError(
        "কাস্টমারের নাম, ফোন, ঠিকানা, Sender Number এবং Transaction ID দিন।"
      );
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
  const cleanWhatsapp = (settings.whatsappNumber || "8801700000000").replace(
    /[^0-9]/g,
    ""
  );
  const isHeroVideo =
    (settings as StoreSettings & { heroMediaType?: string }).heroMediaType ===
      "video" || /\.(mp4|webm|ogg)(\?|$)/i.test(settings.heroBannerUrl || "");

  const seoJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: settings.siteName || "IBRO Fashion House",
        url:
          typeof window !== "undefined"
            ? window.location.origin
            : "https://ibrofashion.com",
        logo: settings.logoUrl || undefined,
      },
      {
        "@type": "WebSite",
        name: settings.siteName || "IBRO Fashion House",
        url:
          typeof window !== "undefined"
            ? window.location.origin
            : "https://ibrofashion.com",
        potentialAction: {
          "@type": "SearchAction",
          target: `${
            typeof window !== "undefined"
              ? window.location.origin
              : "https://ibrofashion.com"
          }/?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <main className="ibro-page">
      <style>{`
        .ibro-page {
          min-height: 100vh;
          background: ${creamBg};
          color: ${navy};
          font-family: 'Hind Siliguri', 'DM Sans', sans-serif;
          overflow-x: hidden;
        }
        .ibro-container {
          width: 100%;
          max-width: 1280px;
          margin: 0 auto;
          padding-left: 16px;
          padding-right: 16px;
        }
        .ibro-topbar {
          background: ${navy};
          color: #fff;
          font-size: 11px;
          padding: 8px 16px;
        }
        .ibro-topbar-inner {
          max-width: 1280px;
          margin: 0 auto;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ibro-header {
          position: sticky;
          top: 0;
          z-index: 30;
          background: rgba(255,255,255,0.96);
          border-bottom: 1px solid #E6DFD3;
        }
        .ibro-header-inner {
          max-width: 1280px;
          margin: 0 auto;
          padding: 0 16px;
          height: 76px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
        }
        .ibro-logo-img {
          height: 48px !important;
          max-height: 48px !important;
          width: auto !important;
          max-width: 170px !important;
          object-fit: contain;
          display: block;
        }
        .ibro-search-pill {
          display: flex;
          align-items: center;
          flex: 1;
          max-width: 420px;
          background: #F6F3EE;
          border: 1px solid #DFD6C7;
          border-radius: 9999px;
          padding: 4px 4px 4px 14px;
          gap: 8px;
        }
        .ibro-search-pill input {
          flex: 1;
          min-width: 0;
          border: 0;
          background: transparent;
          font-size: 12px;
          outline: none;
          color: ${navy};
        }
        .ibro-search-btn {
          background: ${navy};
          color: #fff;
          border: 0;
          border-radius: 9999px;
          padding: 8px 16px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .ibro-nav {
          display: flex;
          align-items: center;
          gap: 18px;
          font-size: 11px;
          font-weight: 600;
        }
        .ibro-nav a, .ibro-nav button {
          background: transparent;
          border: 0;
          color: ${navy};
          text-decoration: none;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          cursor: pointer;
          white-space: nowrap;
        }
        .ibro-hero {
          position: relative;
          border-radius: 24px;
          overflow: hidden;
          min-height: 360px;
          display: flex;
          align-items: center;
          background: ${navy};
          margin-top: 18px;
        }
        .ibro-hero-media {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          opacity: 0.72;
        }
        .ibro-hero-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(90deg, rgba(15,37,55,0.95) 0%, rgba(15,37,55,0.75) 55%, rgba(15,37,55,0.25) 100%);
        }
        .ibro-hero-content {
          position: relative;
          z-index: 2;
          padding: 40px 56px;
          max-width: 560px;
          color: #fff;
        }
        .ibro-cat-grid {
          display: grid;
          grid-template-columns: repeat(8, minmax(0, 1fr));
          gap: 10px;
          background: #fff;
          border: 1px solid #EAE3D9;
          border-radius: 18px;
          padding: 12px;
          margin-top: 20px;
        }
        .ibro-cat-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 10px 6px;
          border-radius: 12px;
          border: 1px solid transparent;
          background: #FAF7F2;
          color: ${navy};
          font-size: 11px;
          font-weight: 600;
          text-align: center;
          cursor: pointer;
        }
        .ibro-prod-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 16px;
        }
        .ibro-prod-card {
          background: #fff;
          border: 1px solid #EAE3D9;
          border-radius: 18px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .ibro-prod-thumb {
          position: relative;
          aspect-ratio: 3 / 4;
          background: #FAF7F2;
          overflow: hidden;
        }
        .ibro-prod-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        @media (max-width: 1024px) {
          .ibro-nav { display: none; }
          .ibro-cat-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .ibro-prod-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 640px) {
          .ibro-search-pill { display: none; }
          .ibro-hero-content { padding: 28px 24px; }
          .ibro-cat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .ibro-prod-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoJsonLd) }}
      />

      {/* Top Announcement Bar */}
      <div className="ibro-topbar">
        <div className="ibro-topbar-inner">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <span>🚚 Fast Delivery Across Bangladesh</span>
            <span>|</span>
            <span>🛡️ Secure Payment</span>
            <span>|</span>
            <span>↺ Easy Return</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ color: gold, fontWeight: 600 }}>
              Welcome to {settings.siteName || "IBRO Fashion House"}
            </span>
            <span>♡ {wishlist.length}</span>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="ibro-header">
        <div className="ibro-header-inner">
          <Link
            href="/"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              textDecoration: "none",
              flexShrink: 0,
            }}
          >
            {settings.logoUrl ? (
              <img
                src={withCacheBust(settings.logoUrl, dataVersion)}
                alt={settings.siteName}
                className="ibro-logo-img"
              />
            ) : (
              <div>
                <div
                  style={{
                    fontFamily: "'Playfair Display', serif",
                    fontSize: 24,
                    fontWeight: 700,
                    color: navy,
                    lineHeight: 1,
                  }}
                >
                  {settings.siteName || "IBRO"}
                </div>
                <div
                  style={{
                    fontSize: 9,
                    letterSpacing: "0.24em",
                    color: "#5A6F78",
                    fontWeight: 600,
                  }}
                >
                  {settings.siteSubName || "FASHION HOUSE"}
                </div>
              </div>
            )}
          </Link>

          <div className="ibro-search-pill">
            <span>🔍</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search for products, ID or category..."
            />
            <button
              type="button"
              onClick={() =>
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })
              }
              className="ibro-search-btn"
            >
              Search <span style={{ color: gold }}>→</span>
            </button>
          </div>

          <nav className="ibro-nav">
            <Link
              href="/"
              onClick={() => setFilter("All")}
              style={{ borderBottom: `2px solid ${gold}`, paddingBottom: 2 }}
            >
              <span>⌂</span>
              <span>Home</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setFilter("All");
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <span>▦</span>
              <span>Shop</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter("Offers");
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <span>🏷</span>
              <span>Offers</span>
            </button>
            <a href="#about">
              <span>☆</span>
              <span>About</span>
            </a>
            <a
              href={`https://wa.me/${cleanWhatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>☎</span>
              <span>Contact</span>
            </a>
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <Link
              href="/account"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 12px",
                borderRadius: 9999,
                border: "1px solid #DFD6C7",
                background: "#FAF7F2",
                color: navy,
                fontSize: 12,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <span>👤</span>
              <span>
                {currentUser ? currentUser.full_name.split(" ")[0] : "My Account"}
              </span>
              {currentUser && (
                <span
                  style={{
                    background: "#fff",
                    border: "1px solid #E6DFD3",
                    borderRadius: 9999,
                    padding: "1px 6px",
                    fontSize: 10,
                  }}
                >
                  {userOrdersCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 14px",
                borderRadius: 9999,
                border: 0,
                background: navy,
                color: "#fff",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <span>🛍</span>
              <span
                style={{
                  background: "#DC2626",
                  color: "#fff",
                  borderRadius: 9999,
                  padding: "1px 6px",
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      {(settings as StoreSettings & { showHeroBanner?: boolean }).showHeroBanner !== false && (
        <div className="ibro-container">
          <section className="ibro-hero">
            {settings.heroBannerUrl &&
              (isHeroVideo ? (
                <video
                  src={withCacheBust(settings.heroBannerUrl, dataVersion)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="ibro-hero-media"
                />
              ) : (
                <img
                  src={withCacheBust(settings.heroBannerUrl, dataVersion)}
                  alt={settings.siteName}
                  className="ibro-hero-media"
                />
              ))}
            <div className="ibro-hero-overlay" />

            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => setHeroSlide((s) => (s === 0 ? 4 : s - 1))}
              style={{
                position: "absolute",
                left: 14,
                zIndex: 3,
                width: 34,
                height: 34,
                borderRadius: 9999,
                border: "1px solid rgba(255,255,255,0.45)",
                background: "rgba(0,0,0,0.25)",
                color: "#fff",
                cursor: "pointer",
              }}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setHeroSlide((s) => (s + 1) % 5)}
              style={{
                position: "absolute",
                right: 14,
                zIndex: 3,
                width: 34,
                height: 34,
                borderRadius: 9999,
                border: "1px solid rgba(255,255,255,0.45)",
                background: "rgba(0,0,0,0.25)",
                color: "#fff",
                cursor: "pointer",
              }}
            >
              ›
            </button>

            <div className="ibro-hero-content">
              <div
                style={{
                  fontSize: 11,
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  color: gold,
                  fontWeight: 600,
                }}
              >
                — {settings.siteName || "IBRO FASHION HOUSE"}
              </div>
              <h1
                style={{
                  fontFamily: "'Playfair Display', serif",
                  fontSize: "clamp(32px, 5vw, 56px)",
                  lineHeight: 1.08,
                  margin: "10px 0 0",
                }}
              >
                {settings.heroTitleLine1 || "Style that feels"}{" "}
                <span style={{ fontStyle: "italic", color: gold, display: "block" }}>
                  {settings.heroTitleItalic || "like you."}
                </span>
              </h1>
              <p style={{ marginTop: 12, fontSize: 13, color: "#E5E7EB" }}>
                {settings.heroDescription ||
                  "Premium Fashion • Modern Look • Timeless Elegance"}
              </p>
              <a
                href="#shop"
                style={{
                  display: "inline-block",
                  marginTop: 20,
                  padding: "11px 24px",
                  borderRadius: 9999,
                  background: "#F2E09D",
                  color: navy,
                  fontSize: 13,
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Shop Now →
              </a>
            </div>

            <div
              style={{
                position: "absolute",
                bottom: 14,
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 3,
                display: "flex",
                gap: 6,
              }}
            >
              {[0, 1, 2, 3, 4].map((dot) => (
                <button
                  key={dot}
                  type="button"
                  onClick={() => setHeroSlide(dot)}
                  style={{
                    width: heroSlide === dot ? 20 : 8,
                    height: 8,
                    borderRadius: 9999,
                    border: 0,
                    background: heroSlide === dot ? gold : "rgba(255,255,255,0.5)",
                    cursor: "pointer",
                  }}
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 8-Column Category Strip */}
      <div className="ibro-container">
        <section className="ibro-cat-grid">
          {CATEGORY_STRIP.map((cat) => {
            const active = filter === cat.filterKey;
            return (
              <button
                type="button"
                key={cat.name}
                onClick={() => {
                  setFilter(active ? "All" : cat.filterKey);
                  document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="ibro-cat-card"
                style={
                  active
                    ? { borderColor: gold, background: "#FFF9EC" }
                    : undefined
                }
              >
                <span style={{ fontSize: 22 }}>{cat.icon}</span>
                <span>{cat.name}</span>
              </button>
            );
          })}
        </section>
      </div>

      {/* Our Collection */}
      <div className="ibro-container" style={{ paddingTop: 32, paddingBottom: 72 }}>
        <section id="shop">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginBottom: 20,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 4,
                  height: 28,
                  borderRadius: 9999,
                  background: gold,
                  display: "inline-block",
                }}
              />
              <div>
                <h2
                  style={{
                    fontFamily: "'Playfair Display', serif",
                    fontSize: 28,
                    margin: 0,
                    color: navy,
                  }}
                >
                  Our Collection
                </h2>
                <div style={{ fontSize: 12, color: "#6E828B" }}>
                  {filter === "All"
                    ? `Discover the best from ${settings.siteName || "IBRO Fashion House"}`
                    : `Category: ${filter} (${shown.length} items)`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setFilter("All");
                setSearch("");
              }}
              style={{
                background: navy,
                color: "#fff",
                border: 0,
                borderRadius: 9999,
                padding: "10px 18px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              View All Products →
            </button>
          </div>

          {loadingStore ? (
            <p style={{ textAlign: "center", padding: "48px 0", color: "#6E828B" }}>
              Loading products...
            </p>
          ) : (
            <div className="ibro-prod-grid">
              {shown.map((p, idx) => {
                const sel = getProductSelection(p);
                const ratingInfo = getProductRatingStats(p.id);
                const hasDiscount = p.compare_at_price && p.compare_at_price > p.price;
                const discountPct = hasDiscount
                  ? Math.round(
                      (((p.compare_at_price as number) - p.price) /
                        (p.compare_at_price as number)) *
                        100
                    )
                  : 0;
                const productHref = `/product/${p.slug || p.id}`;

                return (
                  <article key={p.id} className="ibro-prod-card">
                    <div>
                      <div className="ibro-prod-thumb">
                        <Link href={productHref} style={{ display: "block", height: "100%" }}>
                          {p.image_urls?.[0] && (
                            <img
                              src={withCacheBust(p.image_urls[0], dataVersion)}
                              alt={p.name}
                            />
                          )}
                        </Link>
                        <span
                          style={{
                            position: "absolute",
                            top: 10,
                            left: 10,
                            padding: "3px 10px",
                            borderRadius: 9999,
                            fontSize: 10,
                            fontWeight: 700,
                            color: hasDiscount || idx !== 2 ? "#fff" : navy,
                            background: hasDiscount
                              ? "#DC2626"
                              : idx === 2
                              ? gold
                              : "#15803D",
                          }}
                        >
                          {hasDiscount
                            ? `-${discountPct}%`
                            : idx === 2
                            ? "Best Seller"
                            : "New"}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(p.id)}
                          style={{
                            position: "absolute",
                            top: 10,
                            right: 10,
                            width: 30,
                            height: 30,
                            borderRadius: 9999,
                            border: 0,
                            background: "rgba(255,255,255,0.95)",
                            cursor: "pointer",
                          }}
                        >
                          {wishlist.includes(p.id) ? "❤️" : "🤍"}
                        </button>
                      </div>

                      <div style={{ padding: 14 }}>
                        <div style={{ fontSize: 10, color: gold, fontWeight: 700 }}>
                          {"★".repeat(Math.round(ratingInfo.avg))} {ratingInfo.avg}{" "}
                          <span style={{ color: "#6E828B", fontWeight: 400 }}>
                            ({ratingInfo.count || 124})
                          </span>
                        </div>
                        <Link
                          href={productHref}
                          style={{
                            display: "block",
                            marginTop: 4,
                            fontSize: 14,
                            fontWeight: 700,
                            color: navy,
                            textDecoration: "none",
                          }}
                        >
                          {p.name}
                        </Link>
                        <div style={{ fontSize: 10, color: "#6E828B", marginTop: 2 }}>
                          ID: <strong>{p.sku}</strong>
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8 }}>
                          {(p.sizes || ["M"]).slice(0, 4).map((sz) => (
                            <button
                              type="button"
                              key={sz}
                              onClick={() =>
                                setSelectedVariants((prev) => ({
                                  ...prev,
                                  [p.id]: { ...sel, size: sz },
                                }))
                              }
                              style={{
                                padding: "2px 6px",
                                fontSize: 9,
                                borderRadius: 4,
                                border: "1px solid #DDD4C5",
                                background: sel.size === sz ? navy : "#FAF7F2",
                                color: sel.size === sz ? "#fff" : navy,
                                cursor: "pointer",
                              }}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        padding: "0 14px 14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 14 }}>
                          ৳{Number(p.price).toLocaleString("en-BD")}
                        </strong>
                        {hasDiscount && (
                          <div
                            style={{
                              fontSize: 10,
                              color: "#9CA3AF",
                              textDecoration: "line-through",
                            }}
                          >
                            ৳{Number(p.compare_at_price).toLocaleString("en-BD")}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => addToBag(p)}
                        style={{
                          background: navy,
                          color: "#fff",
                          border: 0,
                          borderRadius: 9999,
                          padding: "8px 12px",
                          fontSize: 10,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {p.stock <= 0 ? "Out" : "🛒 Add to Cart"}
                      </button>
                    </div>
                  </article>
                );
              })}

              <aside
                id="about"
                style={{
                  background: navy,
                  color: "#fff",
                  borderRadius: 18,
                  padding: 24,
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minHeight: 320,
                }}
              >
                <div style={{ margin: "auto 0" }}>
                  <div style={{ fontSize: 30, color: gold }}>♛</div>
                  <div
                    style={{
                      fontFamily: "'Playfair Display', serif",
                      fontSize: 32,
                      fontWeight: 700,
                      color: gold,
                      marginTop: 6,
                    }}
                  >
                    {settings.siteName || "IBRO"}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      letterSpacing: "0.22em",
                      color: "rgba(255,255,255,0.8)",
                    }}
                  >
                    — {settings.siteSubName || "FASHION HOUSE"} —
                  </div>
                  <p
                    style={{
                      fontFamily: "'Playfair Display', serif",
                      fontStyle: "italic",
                      fontSize: 14,
                      color: "rgba(255,255,255,0.9)",
                      marginTop: 18,
                    }}
                  >
                    Shalintay Morjada,
                    <br />
                    Poshake Abhijatya
                  </p>
                </div>
                <a
                  href="#shop"
                  style={{
                    background: "#F2E09D",
                    color: navy,
                    padding: "10px 14px",
                    borderRadius: 9999,
                    fontSize: 12,
                    fontWeight: 700,
                    textDecoration: "none",
                  }}
                >
                  Explore More →
                </a>
              </aside>
            </div>
          )}
        </section>
      </div>

      {/* Shopping Bag & Advance Payment Drawer */}
      {checkoutOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            justifyContent: "flex-end",
          }}
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            style={{
              background: "#fff",
              width: "100%",
              maxWidth: 440,
              height: "100%",
              overflowY: "auto",
              padding: 24,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #E6DFD3",
                paddingBottom: 12,
              }}
            >
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, margin: 0 }}>
                Shopping Bag &amp; Checkout
              </h2>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                style={{ background: "transparent", border: 0, fontSize: 16, cursor: "pointer" }}
              >
                ✕
              </button>
            </div>

            {orderSuccess ? (
              <div
                style={{
                  marginTop: 18,
                  padding: 16,
                  borderRadius: 16,
                  background: "#ECFDF5",
                  border: "1px solid #A7F3D0",
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 700, color: "#065F46" }}>
                  ✅ অর্ডার সফলভাবে জমা হয়েছে! ({orderSuccess.orderNumber})
                </div>
                <div style={{ marginTop: 6 }}>
                  Customer: <strong>{orderSuccess.customerName}</strong> ({orderSuccess.phone})
                </div>
                <div>Address: {orderSuccess.address}</div>
                <ul style={{ paddingLeft: 16, margin: "8px 0" }}>
                  {orderSuccess.items.map((it, i) => (
                    <li key={i}>
                      {it.name} [ID: {it.sku}] — {it.size}, {it.color} × {it.quantity}
                    </li>
                  ))}
                </ul>
                <div>
                  {orderSuccess.paymentMethod} Advance: <strong>৳{orderSuccess.advance}</strong> ·
                  TrxID: <strong>{orderSuccess.transactionId}</strong>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOrderSubmit} style={{ marginTop: 14, display: "grid", gap: 10 }}>
                {cart.length === 0 ? (
                  <p style={{ fontSize: 12, color: "#6B7280" }}>আপনার ব্যাগ খালি।</p>
                ) : (
                  cart.map((item, idx) => (
                    <div
                      key={`${item.productId}-${item.size}-${item.color}`}
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        background: "#FAF7F2",
                        border: "1px solid #E6DFD3",
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <div>
                          <strong>{item.name}</strong>
                          <div style={{ fontSize: 10, color: "#6E828B" }}>
                            Product ID: <strong>{item.sku}</strong> · Size: {item.size} · Color:{" "}
                            {item.color}
                          </div>
                        </div>
                        <strong>৳{item.price * item.quantity}</strong>
                      </div>
                      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                        <button type="button" onClick={() => updateQty(idx, -1)}>
                          -
                        </button>
                        <span>{item.quantity}</span>
                        <button type="button" onClick={() => updateQty(idx, 1)}>
                          +
                        </button>
                      </div>
                    </div>
                  ))
                )}

                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="কাস্টমারের নাম *"
                  style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD4C5" }}
                />
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="মোবাইল নম্বর *"
                  style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD4C5" }}
                />
                <select
                  value={deliveryZone}
                  onChange={(e) => setDeliveryZone(e.target.value as "inside" | "outside")}
                  style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD4C5", background: "#fff" }}
                >
                  <option value="inside">ঢাকার ভিতরে (৳{settings.deliveryFeeInsideDhaka})</option>
                  <option value="outside">ঢাকার বাইরে (৳{settings.deliveryFeeOutsideDhaka})</option>
                </select>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="সম্পূর্ণ ঠিকানা *"
                  style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD4C5" }}
                />

                <div
                  style={{
                    padding: 12,
                    borderRadius: 14,
                    background: "#FAF7F2",
                    border: "1px solid #E6DFD3",
                    fontSize: 12,
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <strong>অগ্রিম পেমেন্ট (bKash / Nagad / Rocket)</strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => setPaymentMethod(m)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 8,
                          border: "1px solid #DDD4C5",
                          background: paymentMethod === m ? navy : "#fff",
                          color: paymentMethod === m ? "#fff" : navy,
                          cursor: "pointer",
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div>
                    {paymentMethod} Number: <strong>{merchantNumber}</strong> · Advance:{" "}
                    <strong>৳{requiredAdvance}</strong>
                  </div>
                  <input
                    required
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="Sender Number"
                    style={{ padding: 8, borderRadius: 8, border: "1px solid #DDD4C5", background: "#fff" }}
                  />
                  <input
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="Transaction ID (TrxID)"
                    style={{ padding: 8, borderRadius: 8, border: "1px solid #DDD4C5", background: "#fff" }}
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
                  <span>
                    Subtotal: ৳{subtotal} + Delivery: ৳{deliveryFee}
                  </span>
                  <span>Total: ৳{grandTotal}</span>
                </div>

                {orderError && <div style={{ color: "#DC2626", fontSize: 12 }}>{orderError}</div>}

                <button
                  type="submit"
                  disabled={submitting || cart.length === 0}
                  style={{
                    background: navy,
                    color: "#fff",
                    border: 0,
                    borderRadius: 9999,
                    padding: 12,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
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
        style={{
          position: "fixed",
          bottom: 20,
          right: 20,
          zIndex: 40,
          background: "#25D366",
          color: "#fff",
          padding: "10px 16px",
          borderRadius: 9999,
          fontSize: 12,
          fontWeight: 600,
          textDecoration: "none",
          boxShadow: "0 8px 20px rgba(0,0,0,0.18)",
        }}
      >
        💬 WhatsApp Support
      </a>
    </main>
  );
}
