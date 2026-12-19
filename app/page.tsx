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

const PREMIUM_CATEGORIES = [
  { name: "Men's Fashion", filterKey: "Men", icon: "👔" },
  { name: "Women's Fashion", filterKey: "Women", icon: "👗" },
  { name: "Fashion Essentials", filterKey: "All", icon: "🧥" },
  { name: "Jeans & Pants", filterKey: "Pants", icon: "👖" },
  { name: "Hoodies & Sweatshirts", filterKey: "Hoodie", icon: "🧶" },
  { name: "Kids Fashion", filterKey: "Kids", icon: "👕" },
  { name: "Accessories", filterKey: "Accessories", icon: "🧢" },
  { name: "Special Offers", filterKey: "Offers", icon: "🎁" },
];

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

export default function Home() {
  const [loadingStore, setLoadingStore] = useState(true);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedVariants, setSelectedVariants] = useState<Record<string, { size: string; color: string }>>({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [dataVersion, setDataVersion] = useState<number>(Date.now());
  const [fullPageProfileOpen, setFullPageProfileOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);

  const [heroBanner, setHeroBanner] = useState<BannerConfig>({
    id: "hero_banner",
    media_type: "image",
    media_url: DEFAULT_SETTINGS.heroBannerUrl,
    subtitle: DEFAULT_SETTINGS.heroBadge || "IBRO FASHION HOUSE",
    title: `${DEFAULT_SETTINGS.heroTitleLine1 || "Style that feels"} ${DEFAULT_SETTINGS.heroTitleItalic || "like you."}`,
    description: DEFAULT_SETTINGS.heroDescription || "Premium Fashion • Modern Look • Timeless Elegance",
    button_text: "Shop Now",
    button_link: "#shop",
    is_active: true,
  });

  const [currentUser, setCurrentUser] = useState<CustomerProfile | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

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

  useEffect(() => {
    let active = true;
    async function loadStoreData() {
      const nowStamp = Date.now();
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
          fetch(`/api/settings?t=${nowStamp}`, { cache: "no-store" }).catch(() => null),
          fetch(`/api/products?t=${nowStamp}`, { cache: "no-store" }).catch(() => null),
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
            .select("id, product_id, customer_id, rating, comment, created_at, customer_profiles(full_name, email, phone)")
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
                rating: r.rating,
                comment: r.comment || "",
                created_at: r.created_at,
              }))
            );
          }
        }
        setDataVersion(nowStamp);
      } finally {
        if (active) setLoadingStore(false);
      }
    }
    loadStoreData();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const sAny = settings as any;
    const isHeroVideo = sAny.heroMediaType === "video" || /\.(mp4|webm|ogg)(\?|$)/i.test(settings.heroBannerUrl || "");
    setHeroBanner((prev) => ({
      ...prev,
      media_type: isHeroVideo ? "video" : "image",
      media_url: settings.heroBannerUrl || prev.media_url,
      subtitle: settings.heroBadge || prev.subtitle,
      title: `${settings.heroTitleLine1 || ""} ${settings.heroTitleItalic || ""}`.trim() || prev.title,
      description: settings.heroDescription || prev.description,
      is_active: sAny.showHeroBanner !== false,
    }));
  }, [settings]);

  const primaryColor = settings.primaryColor || "#0F2537"; // Navy Blue
  const goldColor = "#D4AF37"; // Premium Gold
  const softCream = "#FAF7F2"; // Soft Cream / Off White

  const activeProducts = products.filter((p) => Boolean(p.active));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const matchesFilter =
        filter === "All" ||
        (filter === "Offers"
          ? Boolean(p.compare_at_price && p.compare_at_price > p.price)
          : p.gender.toLowerCase() === filter.toLowerCase() ||
            p.category.toLowerCase().includes(filter.toLowerCase()));
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [activeProducts, filter, search]);

  const getProductSelection = (p: ProductItem) =>
    selectedVariants[p.id] || { size: p.sizes?.[0] || "M", color: p.colors?.[0] || "Default" };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const next = prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId];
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

  const updateQty = (index: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      next[index].quantity += delta;
      if (next[index].quantity <= 0) next.splice(index, 1);
      return next;
    });
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError("");
    if (cart.length === 0 || !customerName.trim() || !phone.trim() || !address.trim() || !senderNumber.trim() || !transactionId.trim()) {
      setOrderError("সব তথ্য এবং Transaction ID সঠিকভাবে দিন।");
      return;
    }

    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const deliveryFee = deliveryZone === "inside" ? Number(settings.deliveryFeeInsideDhaka) : Number(settings.deliveryFeeOutsideDhaka);
    const grandTotal = subtotal + deliveryFee;
    const requiredAdvance = Math.min(Number(settings.advancePaymentAmount || 150), grandTotal);

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          phone: phone.trim(),
          customer_email: currentUser?.email || "",
          customer_id: currentUser?.id || "",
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
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = cart.length === 0 ? 0 : deliveryZone === "inside" ? Number(settings.deliveryFeeInsideDhaka) : Number(settings.deliveryFeeOutsideDhaka);
  const grandTotal = subtotal + deliveryFee;
  const requiredAdvance = Math.min(Number(settings.advancePaymentAmount || 150), grandTotal);
  const cleanWhatsapp = (settings.whatsappNumber || "8801700000000").replace(/[^0-9]/g, "");

  return (
    <main className="min-h-screen" style={{ backgroundColor: softCream, color: primaryColor }}>
      {/* Top Announcement Bar */}
      <div style={{ backgroundColor: primaryColor }} className="text-white text-[11px] py-2 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <span>🚚 Fast Delivery Across Bangladesh</span>
            <span>🔒 Secure Payment</span>
            <span>↺ Easy Return</span>
          </div>
          <span className="hidden sm:inline text-[#D4AF37] font-medium">Welcome to {settings.siteName}</span>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#EAE3D9] shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-20 flex items-center justify-between gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 shrink-0">
            {settings.logoUrl ? (
              <img src={withCacheBust(settings.logoUrl, dataVersion)} alt={settings.siteName} className="h-10 w-auto object-contain" />
            ) : (
              <div>
                <span className="font-serif text-2xl font-bold tracking-wide" style={{ color: primaryColor }}>
                  IBRO
                </span>
                <span className="block text-[9px] tracking-[0.22em] uppercase" style={{ color: goldColor }}>
                  FASHION HOUSE
                </span>
              </div>
            )}
          </Link>

          {/* Search Bar */}
          <div className="hidden md:flex items-center flex-1 max-w-md bg-[#F6F3EE] border border-[#E2D9CC] rounded-full overflow-hidden">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Name, Product ID or Category..."
              className="flex-1 bg-transparent px-4 py-2 text-xs outline-none text-[#0F2537]"
            />
            <button
              type="button"
              onClick={() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })}
              style={{ backgroundColor: primaryColor }}
              className="px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Search →
            </button>
          </div>

          {/* Nav Links */}
          <nav className="hidden lg:flex items-center gap-5 text-xs font-semibold text-[#0F2537]">
            <a href="#" className="hover:text-[#D4AF37]">Home</a>
            <a href="#shop" className="hover:text-[#D4AF37]">Shop</a>
            <button type="button" onClick={() => setFilter("Offers")} className="hover:text-[#D4AF37] cursor-pointer">Offers</button>
            <a href="#story" className="hover:text-[#D4AF37]">About</a>
            <a href={`https://wa.me/${cleanWhatsapp}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#D4AF37]">Contact</a>
          </nav>

          {/* Account & Bag */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/account"
              className="px-3.5 py-2 rounded-full border border-[#DFD6C7] bg-white text-xs font-semibold hover:border-[#0F2537]"
            >
              {currentUser ? currentUser.full_name.split(" ")[0] : "My Account"}
            </Link>
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              style={{ backgroundColor: primaryColor }}
              className="relative px-4 py-2 rounded-full text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
            >
              <span>🛍 Bag</span>
              <span
                style={{ backgroundColor: goldColor, color: primaryColor }}
                className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
              >
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      {heroBanner.is_active && heroBanner.media_url && (
        <section className="max-w-7xl mx-auto px-4 md:px-6 pt-5">
          <div
            className="relative rounded-3xl overflow-hidden min-h-[380px] md:min-h-[440px] flex items-center"
            style={{ backgroundColor: primaryColor }}
          >
            {heroBanner.media_type === "video" ? (
              <video
                src={withCacheBust(heroBanner.media_url, dataVersion)}
                autoPlay
                loop
                muted
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-80"
              />
            ) : (
              <img
                src={withCacheBust(heroBanner.media_url, dataVersion)}
                alt={heroBanner.title || "Hero"}
                className="absolute inset-0 w-full h-full object-cover opacity-80"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0F2537]/95 via-[#0F2537]/70 to-transparent" />
            <div className="relative z-10 p-8 md:p-14 max-w-xl text-white">
              <p className="text-xs tracking-[0.22em] uppercase font-semibold" style={{ color: goldColor }}>
                — {heroBanner.subtitle}
              </p>
              <h1 className="font-serif text-4xl md:text-6xl leading-tight mt-2">
                {settings.heroTitleLine1}{" "}
                <span className="italic" style={{ color: goldColor }}>
                  {settings.heroTitleItalic}
                </span>
              </h1>
              <p className="mt-3 text-xs md:text-sm text-gray-200">{heroBanner.description}</p>
              <a
                href="#shop"
                style={{ backgroundColor: goldColor, color: primaryColor }}
                className="mt-6 inline-block px-7 py-3 rounded-full text-xs md:text-sm font-bold shadow-md hover:opacity-90"
              >
                Shop Now →
              </a>
            </div>
          </div>
        </section>
      )}

      {/* 8 Premium Categories */}
      <section className="max-w-7xl mx-auto px-4 md:px-6 pt-8 pb-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {PREMIUM_CATEGORIES.map((cat) => {
            const active = filter === cat.filterKey;
            return (
              <button
                type="button"
                key={cat.name}
                onClick={() => {
                  setFilter(cat.filterKey);
                  document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
                }}
                className={`p-3 rounded-2xl border text-center transition cursor-pointer ${
                  active
                    ? "bg-[#0F2537] text-white border-[#0F2537]"
                    : "bg-white text-[#0F2537] border-[#EAE3D9] hover:border-[#D4AF37]"
                }`}
              >
                <span className="text-2xl block mb-1">{cat.icon}</span>
                <span className="text-[11px] font-semibold leading-tight block">{cat.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Product Collection */}
      <section id="shop" className="max-w-7xl mx-auto px-4 md:px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="font-serif text-2xl md:text-3xl font-semibold" style={{ color: primaryColor }}>
              Our Collection
            </h2>
            <p className="text-xs text-[#6B7280]">Discover the best from {settings.siteName}</p>
          </div>
          <div className="flex md:hidden w-full">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Name, ID or Category..."
              className="w-full px-4 py-2 rounded-full border border-[#E2D9CC] bg-white text-xs"
            />
          </div>
        </div>

        {loadingStore ? (
          <p className="text-sm text-[#6B7280] py-12 text-center">Loading products...</p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-[#6B7280] py-12 text-center">কোনো প্রোডাক্ট পাওয়া যায়নি।</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {shown.map((p) => {
              const ratingInfo = getProductRatingStats(p.id);
              const hasDiscount = p.compare_at_price && p.compare_at_price > p.price;
              const discountPct = hasDiscount
                ? Math.round((((p.compare_at_price as number) - p.price) / (p.compare_at_price as number)) * 100)
                : 0;
              const productHref = `/product/${p.slug || p.id}`;

              return (
                <article
                  key={p.id}
                  className="bg-white rounded-2xl border border-[#EAE3D9] overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md transition"
                >
                  <div>
                    <div className="relative aspect-[3/4] bg-[#F5F1EB]">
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
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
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
                      <div className="text-[11px] font-semibold" style={{ color: goldColor }}>
                        {"★".repeat(Math.round(ratingInfo.avg))} {ratingInfo.avg}{" "}
                        <span className="text-[#6B7280] font-normal">({ratingInfo.count})</span>
                      </div>
                      <Link href={productHref} className="block font-serif text-base font-semibold text-[#0F2537] hover:underline truncate">
                        {p.name}
                      </Link>
                      <div className="flex items-center gap-2">
                        <strong className="text-base" style={{ color: primaryColor }}>
                          ৳{Number(p.price).toLocaleString("en-BD")}
                        </strong>
                        {hasDiscount && (
                          <span className="text-xs text-gray-400 line-through">
                            ৳{Number(p.compare_at_price).toLocaleString("en-BD")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => addToBag(p)}
                      style={{ backgroundColor: primaryColor }}
                      className="flex-1 py-2.5 rounded-full text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      {p.stock <= 0 ? "Out of Stock" : "Add to Cart"}
                    </button>
                    <Link
                      href={productHref}
                      className="px-3 py-2.5 rounded-full border border-[#DFD6C7] text-[11px] font-semibold text-[#0F2537]"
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

      {/* Shopping Bag Drawer */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" onClick={() => setCheckoutOpen(false)}>
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="font-serif text-xl font-bold" style={{ color: primaryColor }}>Shopping Bag</h2>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="text-sm font-bold cursor-pointer">✕</button>
            </div>
            {orderSuccess ? (
              <div className="mt-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2">
                <p className="font-bold text-emerald-800">✅ অর্ডার সফলভাবে জমা হয়েছে! ({orderSuccess.orderNumber})</p>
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
                <input required placeholder="Full Name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full p-2.5 rounded-lg border text-sm" />
                <input required placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full p-2.5 rounded-lg border text-sm" />
                <select value={deliveryZone} onChange={(e) => setDeliveryZone(e.target.value as "inside" | "outside")} className="w-full p-2.5 rounded-lg border text-sm bg-white">
                  <option value="inside">ঢাকার ভিতরে (৳{settings.deliveryFeeInsideDhaka})</option>
                  <option value="outside">ঢাকার বাইরে (৳{settings.deliveryFeeOutsideDhaka})</option>
                </select>
                <textarea required rows={2} placeholder="Delivery Address" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full p-2.5 rounded-lg border text-sm" />
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE3D9] text-xs space-y-2">
                  <div className="flex gap-2">
                    {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                      <button type="button" key={m} onClick={() => setPaymentMethod(m)} className={`px-3 py-1 rounded border cursor-pointer ${paymentMethod === m ? "bg-[#0F2537] text-white" : "bg-white"}`}>{m}</button>
                    ))}
                  </div>
                  <div>{paymentMethod}: <strong>{paymentMethod === "bKash" ? settings.bkashNumber : paymentMethod === "Nagad" ? settings.nagadNumber : settings.rocketNumber}</strong></div>
                  <input required placeholder="Sender Number" value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} className="w-full p-2 rounded border bg-white text-sm" />
                  <input required placeholder="Transaction ID" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} className="w-full p-2 rounded border bg-white text-sm" />
                </div>
                {orderError && <p className="text-xs text-red-600 font-medium">{orderError}</p>}
                <button type="submit" disabled={submitting} style={{ backgroundColor: primaryColor }} className="w-full py-3 rounded-full text-white text-xs font-semibold cursor-pointer">
                  {submitting ? "অর্ডার প্রসেস হচ্ছে..." : `অগ্রিম ৳${requiredAdvance} পরিশোধ সাপেক্ষে অর্ডার করুন (মোট ৳${grandTotal})`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* WhatsApp Floating Button */}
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
