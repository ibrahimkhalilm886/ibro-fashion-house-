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
    <main
      className="min-h-screen"
      style={{
        backgroundColor: creamBg,
        color: navy,
        fontFamily: "'Hind Siliguri', 'DM Sans', sans-serif",
      }}
    >
      {/* Google SEO Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoJsonLd) }}
      />

      {/* Top Announcement Bar */}
      <div style={{ backgroundColor: navy }} className="text-white text-[11px] py-2 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>🚚 Fast Delivery Across Bangladesh</span>
            <span className="opacity-40">|</span>
            <span>🛡️ Secure Payment</span>
            <span className="opacity-40">|</span>
            <span>↺ Easy Return</span>
          </div>
          <div className="flex items-center gap-3">
            <span style={{ color: gold }} className="font-medium">
              Welcome to {settings.siteName || "IBRO Fashion House"}
            </span>
            <span className="text-white/80">♡ {wishlist.length}</span>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E6DFD3]">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-20 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            {settings.logoUrl ? (
              <img
                src={withCacheBust(settings.logoUrl, dataVersion)}
                alt={settings.siteName}
                className="h-11 w-auto object-contain"
              />
            ) : (
              <div className="leading-none">
                <span
                  className="text-2xl font-bold tracking-tight"
                  style={{ fontFamily: "'Playfair Display', serif", color: navy }}
                >
                  {settings.siteName || "IBRO"}
                </span>
                <span
                  className="block text-[9px] tracking-[0.26em] uppercase mt-0.5 font-semibold"
                  style={{ color: "#5A6F78" }}
                >
                  — {settings.siteSubName || "FASHION HOUSE"} —
                </span>
              </div>
            )}
          </Link>

          {/* Unique Pill Search Bar */}
          <div className="hidden lg:flex items-center flex-1 max-w-md bg-[#F6F3EE] border border-[#DFD6C7] rounded-full p-1 pl-4 shadow-inner focus-within:border-[#D4AF37] transition">
            <span className="text-sm text-[#6E828B] mr-2">🔍</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search for products, ID or category..."
              className="flex-1 bg-transparent text-xs outline-none text-[#0F2537] placeholder:text-[#7B8B93]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="px-2 text-xs text-[#6E828B] hover:text-[#0F2537] cursor-pointer"
              >
                ✕
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })
              }
              style={{ backgroundColor: navy }}
              className="px-5 py-2 rounded-full text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5 hover:opacity-95 transition"
            >
              <span>Search</span>
              <span style={{ color: gold }}>→</span>
            </button>
          </div>

          {/* Icon Navigation */}
          <nav className="hidden xl:flex items-center gap-5 text-[11px] font-semibold text-[#0F2537]">
            <Link
              href="/"
              onClick={() => setFilter("All")}
              className="flex flex-col items-center gap-0.5 border-b-2 pb-0.5"
              style={{ borderColor: gold }}
            >
              <span className="text-sm">⌂</span>
              <span>Home</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setFilter("All");
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="flex flex-col items-center gap-0.5 hover:text-[#D4AF37] cursor-pointer"
            >
              <span className="text-sm">▦</span>
              <span>Shop</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter("Offers");
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="flex flex-col items-center gap-0.5 hover:text-[#D4AF37] cursor-pointer"
            >
              <span className="text-sm">🏷</span>
              <span>Offers</span>
            </button>
            <a href="#about" className="flex flex-col items-center gap-0.5 hover:text-[#D4AF37]">
              <span className="text-sm">☆</span>
              <span>About</span>
            </a>
            <a
              href={`https://wa.me/${cleanWhatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center gap-0.5 hover:text-[#D4AF37]"
            >
              <span className="text-sm">☎</span>
              <span>Contact</span>
            </a>
          </nav>

          {/* Right Actions: My Account + Cart */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/account"
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#E2D9CB] bg-[#FAF7F2] hover:border-[#D4AF37] text-xs font-semibold transition"
            >
              {currentUser?.avatar_url ? (
                <img
                  src={withCacheBust(currentUser.avatar_url, dataVersion)}
                  alt={currentUser.full_name}
                  className="w-6 h-6 rounded-full object-cover border border-[#D4AF37]"
                />
              ) : (
                <span className="text-sm">👤</span>
              )}
              <span className="hidden sm:inline">
                {currentUser ? currentUser.full_name.split(" ")[0] : "My Account"}
              </span>
              {currentUser && (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] border border-[#E6DFD3]">
                  {userOrdersCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              style={{ backgroundColor: navy }}
              className="relative px-3.5 py-2 rounded-full text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
            >
              <span>🛍</span>
              <span
                style={{ backgroundColor: "#DC2626" }}
                className="w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
              >
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="lg:hidden px-4 pb-3">
          <div className="flex items-center bg-[#F6F3EE] border border-[#DFD6C7] rounded-full p-1 pl-4">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products, ID or category..."
              className="flex-1 bg-transparent text-xs outline-none"
            />
            <button
              type="button"
              onClick={() =>
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })
              }
              style={{ backgroundColor: navy }}
              className="px-4 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
            >
              Search →
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      {(settings as StoreSettings & { showHeroBanner?: boolean }).showHeroBanner !== false && (
        <section className="max-w-7xl mx-auto px-4 md:px-6 pt-5">
          <div
            className="relative rounded-3xl overflow-hidden min-h-[340px] md:min-h-[430px] flex items-center shadow-sm"
            style={{ backgroundColor: settings.accentBgColor || navy }}
          >
            {settings.heroBannerUrl &&
              (isHeroVideo ? (
                <video
                  src={withCacheBust(settings.heroBannerUrl, dataVersion)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover opacity-80"
                />
              ) : (
                <img
                  src={withCacheBust(settings.heroBannerUrl, dataVersion)}
                  alt={settings.siteName}
                  className="absolute inset-0 w-full h-full object-cover opacity-80"
                />
              ))}

            <div className="absolute inset-0 bg-gradient-to-r from-[#0F2537] via-[#0F2537]/80 to-[#0F2537]/30" />

            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => setHeroSlide((s) => (s === 0 ? 4 : s - 1))}
              className="hidden sm:flex absolute left-4 z-20 w-9 h-9 rounded-full border border-white/40 bg-black/20 text-white items-center justify-center hover:bg-black/40 cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setHeroSlide((s) => (s + 1) % 5)}
              className="hidden sm:flex absolute right-4 z-20 w-9 h-9 rounded-full border border-white/40 bg-black/20 text-white items-center justify-center hover:bg-black/40 cursor-pointer"
            >
              ›
            </button>

            <div className="relative z-10 p-8 md:p-16 max-w-xl text-white">
              <p
                className="text-xs tracking-[0.24em] uppercase font-semibold"
                style={{ color: gold }}
              >
                — {settings.siteName || "IBRO FASHION HOUSE"}
              </p>
              <h1
                className="text-4xl md:text-6xl leading-tight mt-2 font-semibold"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {settings.heroTitleLine1 || "Style that feels"}{" "}
                <span className="italic block" style={{ color: gold }}>
                  {settings.heroTitleItalic || "like you."}
                </span>
              </h1>
              <p className="mt-3 text-xs md:text-sm text-gray-200 tracking-wide">
                {settings.heroDescription ||
                  "Premium Fashion • Modern Look • Timeless Elegance"}
              </p>
              <a
                href="#shop"
                style={{ backgroundColor: "#F2E09D", color: navy }}
                className="mt-6 inline-block px-7 py-3 rounded-full text-xs md:text-sm font-bold hover:opacity-95 transition"
              >
                Shop Now →
              </a>
            </div>

            <div className="hidden md:block absolute right-14 bottom-1/3 z-10 text-right pointer-events-none">
              <p
                className="text-3xl italic text-white/90 leading-snug"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                Fashion
                <br />
                Beyond Trends
              </p>
            </div>

            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5">
              {[0, 1, 2, 3, 4].map((dot) => (
                <button
                  key={dot}
                  type="button"
                  onClick={() => setHeroSlide(dot)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    heroSlide === dot ? "w-5 bg-[#D4AF37]" : "w-2 bg-white/50"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8-Column Serial Category Strip */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 pt-6 pb-2">
        <div className="bg-white rounded-2xl border border-[#EAE3D9] p-3 md:p-4 grid grid-cols-4 md:grid-cols-8 gap-2.5 shadow-2xs">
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
                className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border text-center transition cursor-pointer ${
                  active
                    ? "bg-[#FAF7F2] border-[#D4AF37] shadow-xs"
                    : "bg-transparent border-transparent hover:bg-[#FAF7F2] hover:border-[#EAE3D9]"
                }`}
              >
                <span className="text-2xl">{cat.icon}</span>
                <span className="text-[11px] font-semibold leading-tight text-[#0F2537]">
                  {cat.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Our Collection Section */}
      <section id="shop" className="max-w-7xl mx-auto px-4 md:px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <span className="w-1 h-7 rounded-full" style={{ backgroundColor: gold }} />
            <div>
              <h2
                className="text-2xl md:text-3xl font-bold"
                style={{ fontFamily: "'Playfair Display', serif", color: navy }}
              >
                Our Collection
              </h2>
              <p className="text-xs text-[#6E828B]">
                {filter === "All"
                  ? `Discover the best from ${settings.siteName || "IBRO Fashion House"}`
                  : `Category: ${filter} (${shown.length} items)`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFilter("All");
              setSearch("");
            }}
            style={{ backgroundColor: navy }}
            className="px-5 py-2.5 rounded-full text-white text-xs font-semibold cursor-pointer"
          >
            View All Products →
          </button>
        </div>

        {loadingStore ? (
          <p className="text-sm text-[#6E828B] py-12 text-center">Loading products...</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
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
                <article
                  key={p.id}
                  className="bg-white rounded-2xl border border-[#EAE3D9] overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md transition"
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
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
                          -{discountPct}%
                        </span>
                      ) : idx === 2 ? (
                        <span
                          style={{ backgroundColor: gold, color: navy }}
                          className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                        >
                          Best Seller
                        </span>
                      ) : (
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-bold">
                          New
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/95 shadow text-xs flex items-center justify-center cursor-pointer"
                      >
                        {wishlist.includes(p.id) ? "❤️" : "🤍"}
                      </button>
                    </div>

                    <div className="p-3.5 space-y-1">
                      <div className="text-[10px] font-semibold" style={{ color: gold }}>
                        {"★".repeat(Math.round(ratingInfo.avg))} {ratingInfo.avg}{" "}
                        <span className="text-[#6E828B] font-normal">
                          ({ratingInfo.count || 124})
                        </span>
                      </div>
                      <Link
                        href={productHref}
                        className="block text-sm font-bold text-[#0F2537] hover:underline truncate"
                      >
                        {p.name}
                      </Link>
                      <div className="text-[10px] text-[#6E828B]">
                        ID: <strong>{p.sku}</strong>
                      </div>
                      <div className="flex flex-wrap gap-1 pt-0.5">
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
                            style={
                              sel.size === sz
                                ? { backgroundColor: navy, color: "#FFF" }
                                : undefined
                            }
                            className={`px-1.5 py-0.5 rounded text-[9px] border cursor-pointer ${
                              sel.size === sz
                                ? "border-[#0F2537]"
                                : "bg-[#FAF7F2] border-[#E6DFD3]"
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 flex items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm block leading-none">
                        ৳{Number(p.price).toLocaleString("en-BD")}
                      </strong>
                      {hasDiscount && (
                        <span className="text-[10px] text-gray-400 line-through">
                          ৳{Number(p.compare_at_price).toLocaleString("en-BD")}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => addToBag(p)}
                      style={{ backgroundColor: navy }}
                      className="px-3 py-2 rounded-full text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {p.stock <= 0 ? "Out" : "🛒 Add to Cart"}
                    </button>
                  </div>
                </article>
              );
            })}

            <aside
              id="about"
              style={{ backgroundColor: navy }}
              className="rounded-2xl p-6 text-center text-white flex flex-col items-center justify-between min-h-[300px]"
            >
              <div className="my-auto space-y-3">
                <div className="text-3xl" style={{ color: gold }}>
                  ♛
                </div>
                <div
                  className="text-3xl font-bold tracking-wide"
                  style={{ fontFamily: "'Playfair Display', serif", color: gold }}
                >
                  {settings.siteName || "IBRO"}
                </div>
                <p className="text-[10px] tracking-[0.22em] uppercase text-white/80">
                  — {settings.siteSubName || "FASHION HOUSE"} —
                </p>
                <p
                  className="text-sm italic text-white/90 pt-3"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  Shalintay Morjada,
                  <br />
                  Poshake Abhijatya
                </p>
              </div>
              <a
                href="#shop"
                style={{ backgroundColor: "#F2E09D", color: navy }}
                className="w-full py-2.5 rounded-full text-xs font-bold"
              >
                Explore More →
              </a>
            </aside>
          </div>
        )}
      </section>

      {/* Shopping Bag & Advance Payment Drawer */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="bg-white w-full max-w-md h-full overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E6DFD3] pb-3">
              <h2
                className="text-xl font-bold"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                Shopping Bag &amp; Checkout
              </h2>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {orderSuccess ? (
              <div className="mt-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs space-y-2">
                <p className="font-bold text-emerald-800">
                  ✅ অর্ডার সফলভাবে জমা হয়েছে! ({orderSuccess.orderNumber})
                </p>
                <div>
                  Customer: <strong>{orderSuccess.customerName}</strong> (
                  {orderSuccess.phone})
                </div>
                <div>Address: {orderSuccess.address}</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {orderSuccess.items.map((it, i) => (
                    <li key={i}>
                      {it.name} [ID: {it.sku}] — {it.size}, {it.color} ×{" "}
                      {it.quantity}
                    </li>
                  ))}
                </ul>
                <div>
                  {orderSuccess.paymentMethod} Advance:{" "}
                  <strong>৳{orderSuccess.advance}</strong> · TrxID:{" "}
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
                              Product ID: <strong>{item.sku}</strong> · Size:{" "}
                              {item.size} · Color: {item.color}
                            </div>
                          </div>
                          <span className="font-bold">
                            ৳{item.price * item.quantity}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => updateQty(idx, -1)}
                            className="px-2 py-0.5 rounded border bg-white cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-semibold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(idx, 1)}
                            className="px-2 py-0.5 rounded border bg-white cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    কাস্টমারের নাম *
                  </label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full p-2.5 rounded-xl border border-[#DDD4C5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    মোবাইল নম্বর *
                  </label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full p-2.5 rounded-xl border border-[#DDD4C5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    ডেলিভারি জোন
                  </label>
                  <select
                    value={deliveryZone}
                    onChange={(e) =>
                      setDeliveryZone(e.target.value as "inside" | "outside")
                    }
                    className="w-full p-2.5 rounded-xl border border-[#DDD4C5] text-sm bg-white"
                  >
                    <option value="inside">
                      ঢাকার ভিতরে (৳{settings.deliveryFeeInsideDhaka})
                    </option>
                    <option value="outside">
                      ঢাকার বাইরে (৳{settings.deliveryFeeOutsideDhaka})
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    সম্পূর্ণ ঠিকানা *
                  </label>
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
                  <div className="font-bold">
                    অগ্রিম পেমেন্ট (bKash / Nagad / Rocket)
                  </div>
                  <p className="text-[11px] text-[#5A6F78]">
                    {settings.advancePaymentNote ||
                      "অর্ডার কনফার্ম করতে নির্ধারিত অগ্রিম বিকাশ/নগদ/রকেটে পাঠান।"}
                  </p>
                  <div className="flex gap-2">
                    {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => setPaymentMethod(m)}
                        style={
                          paymentMethod === m
                            ? { backgroundColor: navy, color: "#FFF" }
                            : undefined
                        }
                        className={`px-3 py-1 rounded-lg border cursor-pointer ${
                          paymentMethod === m
                            ? "border-[#0F2537]"
                            : "bg-white border-[#DDD4C5]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div>
                    {paymentMethod} Number: <strong>{merchantNumber}</strong> ·
                    Advance: <strong>৳{requiredAdvance}</strong>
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
                  <span>
                    Subtotal: ৳{subtotal} + Delivery: ৳{deliveryFee}
                  </span>
                  <span>Total: ৳{grandTotal}</span>
                </div>

                {orderError && (
                  <p className="text-xs text-red-600 font-semibold">
                    {orderError}
                  </p>
                )}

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

      {/* WhatsApp Floating Support */}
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
