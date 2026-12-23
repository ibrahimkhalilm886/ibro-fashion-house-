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

interface ReviewQueryRow {
  id: string;
  product_id: string;
  customer_id: string;
  rating: number | null;
  comment: string | null;
  created_at: string;
  customer_profiles?:
    | { full_name?: string; email?: string; phone?: string }
    | Array<{ full_name?: string; email?: string; phone?: string }>
    | null;
}

interface BannerSlide {
  id?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  buttonText?: string;
  buttonLink?: string;
  mediaType?: "image" | "video" | "3d_video" | string;
  mediaUrl?: string;
  isActive?: boolean;
}

interface ExtendedStoreSettings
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
  heroMediaType?: "image" | "video" | "3d" | "3d_video" | string;
  discountMediaType?: "image" | "video" | "3d" | "3d_video" | string;
  showHeroBanner?: boolean;
}

type OrderWithEmail = OrderRecord & {
  customer_email?: string;
  customer_id?: string;
};

const CATEGORY_STRIP = [
  { name: "Men's Fashion", filterKey: "Men", icon: "👔" },
  { name: "Women's Fashion", filterKey: "Women", icon: "👗" },
  { name: "Kids Fashion", filterKey: "Kids", icon: "🧒" },
  { name: "Casual Wear", filterKey: "Shirts", icon: "👕" },
  { name: "Scarves & Shawls", filterKey: "Essentials", icon: "🧣" },
  { name: "Bags & Accessories", filterKey: "Accessories", icon: "👜" },
  { name: "Footwear", filterKey: "Pants", icon: "👟" },
  { name: "Special Offers", filterKey: "Offers", icon: "🎁" },
];

const COLOR_SWATCH_MAP: Record<string, string> = {
  "forest green": "#0F3D2E",
  green: "#0F3D2E",
  black: "#18181B",
  maroon: "#7F1D1D",
  wine: "#7F1D1D",
  blue: "#1D4ED8",
  gold: "#C8A24A",
  cream: "#EFE9DC",
  white: "#F8FAFC",
  default: "#0F3D2E",
};

function getColorHex(colorName: string): string {
  const key = (colorName || "").trim().toLowerCase();
  return COLOR_SWATCH_MAP[key] || (key.startsWith("#") ? key : "#0F3D2E");
}

function withCacheBust(url: string, versionKey?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  if (!versionKey) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(versionKey))}`;
}

function toNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export default function Home() {
  const [loadingStore, setLoadingStore] = useState(true);
  const [settings, setSettings] = useState<ExtendedStoreSettings>(
    DEFAULT_SETTINGS as ExtendedStoreSettings
  );
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, { size: string; color: string }>
  >({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);

  // Product Details Modal (2nd image layout)
  const [activeProduct, setActiveProduct] = useState<ProductItem | null>(null);
  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [detailTab, setDetailTab] = useState<
    "description" | "specifications" | "reviews"
  >("description");
  const [copiedShare, setCopiedShare] = useState(false);

  // Hydration-safe initial version (0 on SSR, updated on client in useEffect)
  const [dataVersion, setDataVersion] = useState<number>(0);
  const [heroSlide, setHeroSlide] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterMsg, setNewsletterMsg] = useState("");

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
    due: number;
    items: OrderItem[];
    customerName: string;
    phone: string;
    address: string;
    paymentMethod: string;
    senderNumber: string;
    transactionId: string;
  } | null>(null);
  const [orderError, setOrderError] = useState("");

  const forest =
    settings.primaryColor && settings.primaryColor !== "#0F2537"
      ? settings.primaryColor
      : "#0F3D2E";
  const gold = settings.accentBgColor || "#C8A24A";
  const creamBg = settings.pageBgColor || "#F5F3EC";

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

        const localCart = localStorage.getItem("ibro_cart");
        if (localCart && active) {
          const parsedCart = JSON.parse(localCart);
          if (Array.isArray(parsedCart)) setCart(parsedCart);
        }

        const localSession = localStorage.getItem("ibro_active_customer");
        if (localSession && active) {
          const parsed = JSON.parse(localSession) as CustomerProfile;
          setCurrentUser(parsed);
          setCustomerName(parsed.full_name || "");
          setPhone(parsed.phone || "");
          setAddress(parsed.address || "");
        }
      } catch {
        // ignore storage errors
      }

      try {
        const [sRes, pRes] = await Promise.all([
          fetch(`/api/settings?t=${stamp}`, { cache: "no-store" }).catch(() => null),
          fetch(`/api/products?t=${stamp}`, { cache: "no-store" }).catch(() => null),
        ]);

        if (sRes && sRes.ok && active) {
          const sData = await sRes.json();
          if (sData.settings) {
            setSettings({
              ...(DEFAULT_SETTINGS as ExtendedStoreSettings),
              ...sData.settings,
            });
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
              (reviewRows as ReviewQueryRow[]).map((r) => {
                const prof = Array.isArray(r.customer_profiles)
                  ? r.customer_profiles[0]
                  : r.customer_profiles;
                return {
                  id: r.id,
                  product_id: r.product_id,
                  customer_id: r.customer_id,
                  customer_name: prof?.full_name || "Customer",
                  customer_email: prof?.email || "",
                  customer_phone: prof?.phone || "",
                  rating: toNum(r.rating, 5),
                  comment: r.comment || "",
                  created_at: r.created_at,
                };
              })
            );
          }
        }
        if (active) setDataVersion(stamp);
      } finally {
        if (active) setLoadingStore(false);
      }
    }
    void loadStoreData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("ibro_cart", JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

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

  const activeBanners = useMemo(() => {
    const list = (settings.banners || []).filter((b) => b.isActive !== false && b.mediaUrl);
    if (list.length > 0) return list;
    if (settings.heroBannerUrl) {
      return [
        {
          id: "default_hero",
          title: settings.heroTitleLine1 || "Style that feels",
          subtitle: settings.heroBadge || "IBRO FASHION HOUSE",
          description:
            settings.heroDescription ||
            "Premium Fashion • Modern Look • Unbeatable Quality",
          buttonText: "Shop Now",
          buttonLink: "#shop",
          mediaType: settings.heroMediaType || "image",
          mediaUrl: settings.heroBannerUrl,
          isActive: true,
        },
      ];
    }
    return [];
  }, [settings]);

  const currentBanner =
    activeBanners.length > 0
      ? activeBanners[heroSlide % activeBanners.length]
      : undefined;

  const activeProducts = products.filter((p) => Boolean(p.active));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const priceVal = toNum(p.price, 0);
      const compareVal = toNum(p.compare_at_price, 0);
      const matchesFilter =
        filter === "All" ||
        (filter === "Offers"
          ? compareVal > priceVal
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
      try {
        localStorage.setItem("ibro_wishlist", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const getProductRatingStats = (productId: string) => {
    const pReviews = reviews.filter((r) => r.product_id === productId);
    if (pReviews.length === 0) return { avg: 4.8, count: 0 };
    const sum = pReviews.reduce((acc, item) => acc + toNum(item.rating, 5), 0);
    return { avg: Number((sum / pReviews.length).toFixed(1)), count: pReviews.length };
  };

  const openProductModal = (p: ProductItem) => {
    setActiveProduct(p);
    setActiveImgIndex(0);
    setZoomed(false);
    setDetailTab("description");
    setCopiedShare(false);
  };

  const addToBag = (p: ProductItem, openCheckout = true) => {
    if (!p.active || toNum(p.stock, 0) <= 0) return;
    const sel = getProductSelection(p);
    const unitPrice = toNum(p.price, 0);
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.productId === p.id &&
          item.size === sel.size &&
          item.color === sel.color
      );
      if (idx > -1) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + 1 } : item
        );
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
          price: unitPrice,
        },
      ];
    });
    setOrderError("");
    setOrderSuccess(null);
    if (openCheckout) {
      setActiveProduct(null);
      setCheckoutOpen(true);
    }
  };

  const updateQty = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item, i) =>
          i === index ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const subtotal = cart.reduce(
    (sum, item) => sum + toNum(item.price, 0) * toNum(item.quantity, 0),
    0
  );
  const deliveryFee =
    cart.length === 0
      ? 0
      : deliveryZone === "inside"
      ? toNum(settings.deliveryFeeInsideDhaka, 60)
      : toNum(settings.deliveryFeeOutsideDhaka, 120);
  const grandTotal = subtotal + deliveryFee;
  const requiredAdvance = Math.min(
    toNum(settings.advancePaymentAmount, 150),
    grandTotal
  );
  const dueAmount = Math.max(0, grandTotal - requiredAdvance);

  const merchantNumber =
    paymentMethod === "bKash"
      ? settings.bkashNumber
      : paymentMethod === "Nagad"
      ? settings.nagadNumber
      : settings.rocketNumber;

  const handleCopyMerchant = () => {
    if (!merchantNumber) return;
    navigator.clipboard?.writeText(String(merchantNumber)).catch(() => null);
    setCopiedNumber(true);
    setTimeout(() => setCopiedNumber(false), 1800);
  };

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
          due_amount: dueAmount,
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
        due: dueAmount,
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
    } catch (err: unknown) {
      setOrderError(err instanceof Error ? err.message : "Order failed");
    } finally {
      setSubmitting(false);
    }
  };

  const totalBagCount = cart.reduce((acc, item) => acc + toNum(item.quantity, 0), 0);
  const social = settings.socialLinks || {};
  const cleanWhatsapp = (
    social.whatsapp ||
    settings.whatsappNumber ||
    "8801700000000"
  ).replace(/[^0-9]/g, "");

  const isHeroVideo =
    currentBanner?.mediaType === "video" ||
    currentBanner?.mediaType === "3d_video" ||
    /\.(mp4|webm|ogg)(\?|$)/i.test(currentBanner?.mediaUrl || "");

  const modalImages = activeProduct
    ? (activeProduct.image_urls && activeProduct.image_urls.length > 0
        ? activeProduct.image_urls
        : [settings.heroBannerUrl || ""]).filter(Boolean)
    : [];
  const modalSelection = activeProduct ? getProductSelection(activeProduct) : null;
  const modalRating = activeProduct
    ? getProductRatingStats(activeProduct.id)
    : { avg: 4.8, count: 0 };
  const modalReviews = activeProduct
    ? reviews.filter((r) => r.product_id === activeProduct.id)
    : [];

  return (
    <main className="ibro-page">
      <style>{`
        .ibro-page { min-height: 100vh; background: ${creamBg}; color: ${forest}; font-family: 'Hind Siliguri', 'DM Sans', sans-serif; overflow-x: hidden; }
        .ibro-container { width: 100%; max-width: 1280px; margin: 0 auto; padding-left: 16px; padding-right: 16px; }
        .ibro-topbar { background: #09281E; color: #F5F3EC; font-size: 11.5px; padding: 8px 16px; }
        .ibro-topbar-inner { max-width: 1280px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
        .ibro-header { position: sticky; top: 0; z-index: 30; background: rgba(255,255,255,0.88); backdrop-filter: blur(16px); border-bottom: 1px solid rgba(200,162,74,0.32); box-shadow: 0 8px 26px rgba(9,40,30,0.06); }
        .ibro-header-inner { max-width: 1280px; margin: 0 auto; padding: 0 16px; height: 76px; display: flex; align-items: center; justify-content: space-between; gap: 14px; }
        .ibro-logo-img { height: 48px !important; max-height: 48px !important; width: auto !important; max-width: 170px !important; object-fit: contain; display: block; }
        .ibro-search-pill { display: flex; align-items: center; flex: 1; max-width: 420px; background: rgba(250,249,245,0.92); backdrop-filter: blur(12px); border: 1px solid rgba(200,162,74,0.4); border-radius: 9999px; padding: 4px 4px 4px 14px; gap: 8px; box-shadow: inset 0 1px 2px rgba(255,255,255,0.85), 0 6px 16px rgba(9,40,30,0.06); }
        .ibro-search-pill input { flex: 1; min-width: 0; border: 0; background: transparent; font-size: 12.5px; outline: none; color: ${forest}; }
        .ibro-glass-3d-btn { position: relative; background: linear-gradient(145deg, ${forest} 0%, #09281E 100%); color: #fff; border: 1px solid rgba(200,162,74,0.55); border-radius: 9999px; padding: 8px 16px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; box-shadow: inset 0 1px 1px rgba(255,255,255,0.35), 0 6px 14px rgba(9,40,30,0.22); transition: transform 0.16s ease, box-shadow 0.16s ease; }
        .ibro-glass-3d-btn:hover { transform: translateY(-1px); box-shadow: inset 0 1px 1px rgba(255,255,255,0.45), 0 10px 20px rgba(9,40,30,0.28); }
        .ibro-glass-3d-btn:active { transform: translateY(1px); }
        .ibro-gold-3d-btn { position: relative; background: linear-gradient(145deg, #DFBE6A 0%, ${gold} 55%, #A68230 100%); color: #09281E; border: 1px solid rgba(255,255,255,0.55); border-radius: 9999px; font-weight: 800; cursor: pointer; box-shadow: inset 0 1px 2px rgba(255,255,255,0.7), 0 8px 18px rgba(166,130,48,0.32); transition: transform 0.16s ease, box-shadow 0.16s ease; }
        .ibro-gold-3d-btn:hover { transform: translateY(-1px); }
        .ibro-gold-3d-btn:active { transform: translateY(1px); }
        .ibro-nav { display: flex; align-items: center; gap: 10px; font-size: 11px; font-weight: 700; }
        .ibro-nav-item { background: linear-gradient(180deg, rgba(255,255,255,0.92), rgba(245,243,236,0.75)); backdrop-filter: blur(10px); border: 1px solid rgba(200,162,74,0.35); border-radius: 14px; color: ${forest}; text-decoration: none; display: flex; flex-direction: column; align-items: center; gap: 2px; cursor: pointer; white-space: nowrap; padding: 6px 11px; box-shadow: inset 0 1px 1px rgba(255,255,255,0.9), 0 4px 10px rgba(9,40,30,0.08); transition: transform 0.16s ease; }
        .ibro-nav-item:hover { transform: translateY(-2px); border-color: ${gold}; }
        .ibro-nav-icon { width: 22px; height: 22px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; background: linear-gradient(145deg, #FFFFFF, #E7DFC8); border: 1px solid rgba(200,162,74,0.45); box-shadow: inset 0 1px 1px #fff, 0 2px 5px rgba(9,40,30,0.12); }
        .ibro-hero { position: relative; border-radius: 26px; overflow: hidden; min-height: 390px; display: flex; align-items: center; background: ${forest}; margin-top: 18px; border: 1.5px solid rgba(200,162,74,0.55); box-shadow: 0 18px 40px rgba(9,40,30,0.16); }
        .ibro-hero::before { content: ""; position: absolute; inset: -18px -28px auto auto; width: 170px; height: 170px; border-radius: 9999px; background: radial-gradient(circle, rgba(223,190,106,0.45) 0%, rgba(200,162,74,0) 70%); z-index: 2; pointer-events: none; }
        .ibro-hero-media { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.78; }
        .ibro-hero-overlay { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(9,40,30,0.92) 0%, rgba(15,61,46,0.68) 52%, rgba(15,61,46,0.18) 100%); }
        .ibro-hero-content { position: relative; z-index: 2; padding: 40px 56px; max-width: 560px; color: #fff; }
        .ibro-cat-grid { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 10px; background: rgba(255,255,255,0.88); backdrop-filter: blur(12px); border: 1px solid rgba(200,162,74,0.35); border-radius: 20px; padding: 12px; margin-top: 20px; box-shadow: 0 10px 24px rgba(9,40,30,0.06); }
        .ibro-cat-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 12px 6px; border-radius: 15px; border: 1px solid rgba(200,162,74,0.22); background: linear-gradient(180deg, #FFFFFF 0%, #FAF5E8 100%); color: ${forest}; font-size: 11.5px; font-weight: 700; text-align: center; cursor: pointer; box-shadow: inset 0 1px 1px #fff, 0 4px 10px rgba(9,40,30,0.06); transition: transform 0.16s ease; }
        .ibro-cat-card:hover { transform: translateY(-2px); border-color: ${gold}; }
        .ibro-prod-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
        .ibro-prod-card { background: rgba(255,255,255,0.96); border: 1px solid #E5DEC9; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 10px 24px rgba(9,40,30,0.06); transition: transform 0.18s ease, box-shadow 0.18s ease; }
        .ibro-prod-card:hover { transform: translateY(-3px); box-shadow: 0 16px 32px rgba(9,40,30,0.12); }
        .ibro-prod-thumb { position: relative; aspect-ratio: 3 / 4; background: #FAF9F5; overflow: hidden; }
        .ibro-prod-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .ibro-trust-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 26px; }
        .ibro-trust-card { background: linear-gradient(180deg, #FFFDF7 0%, #F4ECDC 100%); border: 1px solid rgba(200,162,74,0.35); border-radius: 18px; padding: 14px 16px; display: flex; align-items: center; gap: 12px; box-shadow: inset 0 1px 1px #fff, 0 6px 14px rgba(9,40,30,0.05); }
        .ibro-footer { position: relative; background: linear-gradient(180deg, ${forest} 0%, #09281E 100%); color: #fff; border-radius: 28px; padding: 36px 28px 22px; margin-top: 40px; border: 1.5px solid rgba(200,162,74,0.45); overflow: hidden; }
        .ibro-footer-grid { display: grid; grid-template-columns: 1.25fr 1fr 1.15fr; gap: 28px; }
        .ibro-social-btn { width: 36px; height: 36px; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center; color: #fff; text-decoration: none; font-size: 13px; font-weight: 800; border: 1px solid rgba(255,255,255,0.35); box-shadow: inset 0 1px 1px rgba(255,255,255,0.4), 0 6px 12px rgba(0,0,0,0.22); }
        .ibro-modal-backdrop { position: fixed; inset: 0; z-index: 60; background: rgba(9,40,30,0.62); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 16px; }
        .ibro-modal-card { width: 100%; max-width: 1040px; max-height: 92vh; overflow-y: auto; background: #FAF8F2; border-radius: 26px; border: 1.5px solid rgba(200,162,74,0.5); box-shadow: 0 28px 70px rgba(0,0,0,0.35); padding: 24px; }
        .ibro-detail-grid { display: grid; grid-template-columns: 1.15fr 1.1fr 0.78fr; gap: 22px; }
        .ibro-detail-bottom { display: grid; grid-template-columns: 1.75fr 0.85fr; gap: 22px; margin-top: 22px; }
        @media (max-width: 1024px) {
          .ibro-nav { display: none; }
          .ibro-cat-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .ibro-prod-grid, .ibro-trust-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .ibro-footer-grid, .ibro-detail-grid, .ibro-detail-bottom { grid-template-columns: 1fr; }
        }
        @media (max-width: 640px) {
          .ibro-search-pill { display: none; }
          .ibro-hero-content { padding: 28px 24px; }
          .ibro-cat-grid, .ibro-prod-grid, .ibro-trust-grid { grid-template-columns: 1fr; }
        }
      `}</style>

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
            <span style={{ color: gold, fontWeight: 700 }}>
              Welcome to {settings.siteName || "IBRO Fashion House"}
            </span>
            <span>♡ {wishlist.length}</span>
          </div>
        </div>
      </div>

      <header className="ibro-header">
        <div className="ibro-header-inner">
          <Link
            href="/"
            style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", flexShrink: 0 }}
          >
            {settings.logoUrl ? (
              <img
                src={withCacheBust(settings.logoUrl, dataVersion)}
                alt={settings.siteName}
                className="ibro-logo-img"
              />
            ) : (
              <div>
                <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, fontWeight: 700, color: forest, lineHeight: 1 }}>
                  {settings.siteName || "IBRO"}
                </div>
                <div style={{ fontSize: 9, letterSpacing: "0.24em", color: gold, fontWeight: 700 }}>
                  {settings.siteSubName || "FASHION HOUSE"}
                </div>
              </div>
            )}
          </Link>

          <div className="ibro-search-pill">
            <span className="ibro-nav-icon">🔍</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search for products, ID or category..."
            />
            <button
              type="button"
              onClick={() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" })}
              className="ibro-glass-3d-btn"
            >
              Search <span style={{ color: gold }}>→</span>
            </button>
          </div>

          <nav className="ibro-nav">
            <Link
              href="/"
              onClick={() => setFilter("All")}
              className="ibro-nav-item"
              style={{ borderColor: gold, background: "linear-gradient(180deg, #FFF9EC, #F3E5C2)" }}
            >
              <span className="ibro-nav-icon">⌂</span>
              <span>Home</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setFilter("All");
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="ibro-nav-item"
            >
              <span className="ibro-nav-icon">▦</span>
              <span>Shop</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter("Offers");
                document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="ibro-nav-item"
            >
              <span className="ibro-nav-icon">🏷</span>
              <span>Offers</span>
            </button>
            <a href="#about" className="ibro-nav-item">
              <span className="ibro-nav-icon">☆</span>
              <span>About</span>
            </a>
            <a href={`https://wa.me/${cleanWhatsapp}`} target="_blank" rel="noopener noreferrer" className="ibro-nav-item">
              <span className="ibro-nav-icon">☎</span>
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
                padding: "7px 13px",
                borderRadius: 9999,
                border: "1px solid rgba(200,162,74,0.45)",
                background: "linear-gradient(180deg, #FFFFFF, #F5EFE2)",
                backdropFilter: "blur(10px)",
                color: forest,
                fontSize: 12,
                fontWeight: 700,
                textDecoration: "none",
                boxShadow: "inset 0 1px 1px #fff, 0 4px 10px rgba(9,40,30,0.08)",
              }}
            >
              <span className="ibro-nav-icon">👤</span>
              <span>{currentUser ? currentUser.full_name.split(" ")[0] : "My Account"}</span>
              {currentUser && (
                <span style={{ background: "#fff", border: "1px solid #E5DEC9", borderRadius: 9999, padding: "1px 6px", fontSize: 10 }}>
                  {userOrdersCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="ibro-glass-3d-btn"
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px" }}
            >
              <span>🛍</span>
              <span style={{ background: "#DC2626", color: "#fff", borderRadius: 9999, padding: "1px 6px", fontSize: 10, fontWeight: 700 }}>
                {totalBagCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {settings.showHeroBanner !== false && (
        <div className="ibro-container">
          <section className="ibro-hero">
            {currentBanner?.mediaUrl &&
              (isHeroVideo ? (
                <video
                  src={withCacheBust(currentBanner.mediaUrl, dataVersion)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="ibro-hero-media"
                />
              ) : (
                <img
                  src={withCacheBust(currentBanner.mediaUrl, dataVersion)}
                  alt={settings.siteName}
                  className="ibro-hero-media"
                />
              ))}
            <div className="ibro-hero-overlay" />

            {activeBanners.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setHeroSlide((s) => (s === 0 ? activeBanners.length - 1 : s - 1))}
                  style={{ position: "absolute", left: 14, zIndex: 3, width: 36, height: 36, borderRadius: 9999, border: "1px solid rgba(255,255,255,0.45)", background: "rgba(255,255,255,0.18)", backdropFilter: "blur(8px)", color: "#fff", cursor: "pointer" }}
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setHeroSlide((s) => (s + 1) % activeBanners.length)}
                  style={{ position: "absolute", right: 14, zIndex: 3, width: 36, height: 36, borderRadius: 9999, border: "1px solid rgba(255,255,255,0.45)", background: "rgba(255,255,255,0.18)", backdropFilter: "blur(8px)", color: "#fff", cursor: "pointer" }}
                >
                  ›
                </button>
              </>
            )}

            <div className="ibro-hero-content">
              <div style={{ fontSize: 11, letterSpacing: "0.22em", textTransform: "uppercase", color: gold, fontWeight: 700 }}>
                — {currentBanner?.subtitle || settings.siteName || "IBRO FASHION HOUSE"}
              </div>
              <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(32px, 5vw, 54px)", lineHeight: 1.08, margin: "10px 0 0" }}>
                {currentBanner?.title || settings.heroTitleLine1 || "Style that feels"}{" "}
                <span style={{ fontStyle: "italic", color: gold, display: "block" }}>
                  {settings.heroTitleItalic || "like you."}
                </span>
              </h1>
              <p style={{ marginTop: 12, fontSize: 13.5, color: "#E5E7EB" }}>
                {currentBanner?.description || settings.heroDescription || "Premium Fashion • Modern Look • Unbeatable Quality"}
              </p>
              <a
                href={currentBanner?.buttonLink || "#shop"}
                className="ibro-gold-3d-btn"
                style={{ display: "inline-block", marginTop: 20, padding: "11px 24px", fontSize: 13, textDecoration: "none" }}
              >
                {currentBanner?.buttonText || "Shop Now"} →
              </a>
            </div>

            {activeBanners.length > 1 && (
              <div style={{ position: "absolute", bottom: 14, left: "50%", transform: "translateX(-50%)", zIndex: 3, display: "flex", gap: 6 }}>
                {activeBanners.map((b, idx) => (
                  <button
                    key={b.id || idx}
                    type="button"
                    onClick={() => setHeroSlide(idx)}
                    style={{ width: heroSlide % activeBanners.length === idx ? 20 : 8, height: 8, borderRadius: 9999, border: 0, background: heroSlide % activeBanners.length === idx ? gold : "rgba(255,255,255,0.5)", cursor: "pointer" }}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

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
                style={active ? { borderColor: gold, background: "linear-gradient(180deg, #FFF9EC, #F3E5C2)" } : undefined}
              >
                <span className="ibro-nav-icon" style={{ width: 34, height: 34, fontSize: 18, borderRadius: 12 }}>
                  {cat.icon}
                </span>
                <span>{cat.name}</span>
              </button>
            );
          })}
        </section>
      </div>

      <div className="ibro-container" style={{ paddingTop: 32, paddingBottom: 40 }}>
        <section id="shop">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 4, height: 28, borderRadius: 9999, background: gold, display: "inline-block" }} />
              <div>
                <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, margin: 0, color: forest }}>
                  Our Popular Products
                </h2>
                <div style={{ fontSize: 12, color: "#5B6E66" }}>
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
              className="ibro-glass-3d-btn"
              style={{ padding: "10px 18px" }}
            >
              View All →
            </button>
          </div>

          {loadingStore ? (
            <p style={{ textAlign: "center", padding: "48px 0", color: "#5B6E66" }}>Loading products...</p>
          ) : shown.length === 0 ? (
            <p style={{ textAlign: "center", padding: "48px 0", color: "#5B6E66" }}>
              কোনো প্রোডাক্ট পাওয়া যায়নি। অন্য ক্যাটাগরি বা সার্চ শব্দ চেষ্টা করুন।
            </p>
          ) : (
            <div className="ibro-prod-grid">
              {shown.map((p, idx) => {
                const sel = getProductSelection(p);
                const ratingInfo = getProductRatingStats(p.id);
                const priceVal = toNum(p.price, 0);
                const compareVal = toNum(p.compare_at_price, 0);
                const hasDiscount = compareVal > priceVal && priceVal > 0;
                const discountPct = hasDiscount
                  ? Math.round(((compareVal - priceVal) / compareVal) * 100)
                  : 0;
                const stockCount = toNum(p.stock, 0);

                return (
                  <article key={p.id} className="ibro-prod-card">
                    <div>
                      <div className="ibro-prod-thumb">
                        <button
                          type="button"
                          onClick={() => openProductModal(p)}
                          style={{ display: "block", width: "100%", height: "100%", padding: 0, border: 0, background: "transparent", cursor: "pointer" }}
                        >
                          {p.image_urls?.[0] && (
                            <img src={withCacheBust(p.image_urls[0], dataVersion)} alt={p.name} />
                          )}
                        </button>
                        <span
                          style={{
                            position: "absolute",
                            top: 10,
                            left: 10,
                            padding: "3px 10px",
                            borderRadius: 9999,
                            fontSize: 10,
                            fontWeight: 700,
                            color: hasDiscount || idx !== 2 ? "#fff" : "#09281E",
                            background: hasDiscount ? "#DC2626" : idx === 2 ? gold : forest,
                            boxShadow: "0 4px 10px rgba(0,0,0,0.18)",
                          }}
                        >
                          {hasDiscount ? `${discountPct}% OFF` : idx === 2 ? "Best Seller" : "New"}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(p.id)}
                          style={{ position: "absolute", top: 10, right: 10, width: 32, height: 32, borderRadius: 9999, border: "1px solid rgba(200,162,74,0.35)", background: "rgba(255,255,255,0.92)", backdropFilter: "blur(6px)", cursor: "pointer" }}
                        >
                          {wishlist.includes(p.id) ? "❤️" : "🤍"}
                        </button>
                      </div>

                      <div style={{ padding: 14 }}>
                        <div style={{ fontSize: 10.5, color: gold, fontWeight: 700 }}>
                          {"★".repeat(Math.round(ratingInfo.avg))} {ratingInfo.avg}{" "}
                          <span style={{ color: "#5B6E66", fontWeight: 400 }}>({ratingInfo.count || 124})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openProductModal(p)}
                          style={{ display: "block", width: "100%", textAlign: "left", marginTop: 4, fontSize: 14, fontWeight: 700, color: forest, background: "transparent", border: 0, padding: 0, cursor: "pointer" }}
                        >
                          {p.name}
                        </button>

                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8 }}>
                          {(p.sizes || ["M"]).slice(0, 4).map((sz) => (
                            <button
                              type="button"
                              key={sz}
                              onClick={() => setSelectedVariants((prev) => ({ ...prev, [p.id]: { ...sel, size: sz } }))}
                              style={{
                                padding: "2px 7px",
                                fontSize: 9.5,
                                borderRadius: 5,
                                border: "1px solid #DDD5C4",
                                background: sel.size === sz ? forest : "#FAF9F5",
                                color: sel.size === sz ? "#fff" : forest,
                                cursor: "pointer",
                              }}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>

                        {Array.isArray(p.colors) && p.colors.length > 0 && (
                          <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 7 }}>
                            {p.colors.slice(0, 4).map((clr) => (
                              <button
                                type="button"
                                key={clr}
                                title={clr}
                                onClick={() => setSelectedVariants((prev) => ({ ...prev, [p.id]: { ...sel, color: clr } }))}
                                style={{
                                  width: 14,
                                  height: 14,
                                  borderRadius: 9999,
                                  background: getColorHex(clr),
                                  border: sel.color === clr ? `2px solid ${gold}` : "1px solid rgba(0,0,0,0.2)",
                                  cursor: "pointer",
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ padding: "0 14px 14px", display: "grid", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <strong style={{ fontSize: 15, color: forest }}>৳{priceVal.toLocaleString("en-BD")}</strong>
                        {hasDiscount && (
                          <span style={{ fontSize: 11, color: "#9CA3AF", textDecoration: "line-through" }}>
                            ৳{compareVal.toLocaleString("en-BD")}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={stockCount <= 0}
                        onClick={() => addToBag(p, true)}
                        className="ibro-glass-3d-btn"
                        style={{
                          background: stockCount <= 0 ? "#9CA3AF" : undefined,
                          padding: "9px 12px",
                          fontSize: 11.5,
                          cursor: stockCount <= 0 ? "not-allowed" : "pointer",
                        }}
                      >
                        {stockCount <= 0 ? "Out of Stock" : "🛒 Add to Cart"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Trust Bar */}
          <div className="ibro-trust-grid">
            <div className="ibro-trust-card">
              <span className="ibro-nav-icon" style={{ width: 38, height: 38, fontSize: 19, borderRadius: 12 }}>🚚</span>
              <div><strong style={{ fontSize: 13 }}>Fast Delivery</strong><div style={{ fontSize: 11, color: "#5B6E66" }}>Across Bangladesh</div></div>
            </div>
            <div className="ibro-trust-card">
              <span className="ibro-nav-icon" style={{ width: 38, height: 38, fontSize: 19, borderRadius: 12 }}>🛡️</span>
              <div><strong style={{ fontSize: 13 }}>Secure Payment</strong><div style={{ fontSize: 11, color: "#5B6E66" }}>100% Secure</div></div>
            </div>
            <div className="ibro-trust-card">
              <span className="ibro-nav-icon" style={{ width: 38, height: 38, fontSize: 19, borderRadius: 12 }}>↺</span>
              <div><strong style={{ fontSize: 13 }}>Easy Return</strong><div style={{ fontSize: 11, color: "#5B6E66" }}>Within 7 Days</div></div>
            </div>
            <div className="ibro-trust-card">
              <span className="ibro-nav-icon" style={{ width: 38, height: 38, fontSize: 19, borderRadius: 12 }}>🎧</span>
              <div><strong style={{ fontSize: 13 }}>24/7 Support</strong><div style={{ fontSize: 11, color: "#5B6E66" }}>Always Here</div></div>
            </div>
          </div>
        </section>

        {/* Forest Green Footer */}
        <footer id="about" className="ibro-footer">
          <div className="ibro-footer-grid">
            <div>
              {settings.footerLogoUrl || settings.logoUrl ? (
                <img
                  src={withCacheBust(settings.footerLogoUrl || settings.logoUrl, dataVersion)}
                  alt={settings.siteName}
                  style={{ height: 48, width: "auto", objectFit: "contain", borderRadius: 8 }}
                />
              ) : (
                <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 700, color: "#fff" }}>
                  {settings.siteName || "IBRO"} <span style={{ color: gold, fontSize: 14, display: "block" }}>Fashion House</span>
                </div>
              )}
              <div style={{ fontFamily: "'Playfair Display', serif", fontStyle: "italic", color: gold, marginTop: 8, fontSize: 14 }}>
                {settings.footerTagline || "Style that defines you..."}
              </div>
              <h3 style={{ margin: "14px 0 6px", fontSize: 16 }}>About Us</h3>
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.65, color: "rgba(255,255,255,0.82)" }}>
                {settings.aboutText ||
                  "IBRO Fashion House is a premium fashion brand in Bangladesh, dedicated to bringing you the latest trends with quality and elegance."}
              </p>
              <Link
                href="/account"
                className="ibro-gold-3d-btn"
                style={{ display: "inline-block", marginTop: 14, padding: "8px 18px", fontSize: 12, textDecoration: "none" }}
              >
                Read More →
              </Link>
            </div>

            <div>
              <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Quick Links</h3>
              <div style={{ display: "grid", gap: 8, fontSize: 13 }}>
                <Link href="/" style={{ color: "#fff", textDecoration: "none" }}>› Home</Link>
                <a href="#shop" style={{ color: "#fff", textDecoration: "none" }}>› Shop</a>
                <button type="button" onClick={() => { setFilter("Offers"); document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" }); }} style={{ background: "none", border: 0, color: "#fff", textAlign: "left", padding: 0, cursor: "pointer", fontSize: 13 }}>› Offers</button>
                <a href="#about" style={{ color: "#fff", textDecoration: "none" }}>› About</a>
                <a href={`https://wa.me/${cleanWhatsapp}`} target="_blank" rel="noopener noreferrer" style={{ color: "#fff", textDecoration: "none" }}>› Contact</a>
                <Link href="/account" style={{ color: "#fff", textDecoration: "none" }}>› My Account</Link>
              </div>
            </div>

            <div>
              <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Follow Us</h3>
              <div style={{ display: "flex", gap: 10 }}>
                <a href={social.facebook || "https://facebook.com"} target="_blank" rel="noopener noreferrer" className="ibro-social-btn" style={{ background: "#1877F2" }}>f</a>
                <a href={social.instagram || "https://instagram.com"} target="_blank" rel="noopener noreferrer" className="ibro-social-btn" style={{ background: "#E1306C" }}>◎</a>
                <a href={social.tiktok || "https://tiktok.com"} target="_blank" rel="noopener noreferrer" className="ibro-social-btn" style={{ background: "#111827" }}>♪</a>
                <a href={social.youtube || "https://youtube.com"} target="_blank" rel="noopener noreferrer" className="ibro-social-btn" style={{ background: "#DC2626" }}>▶</a>
              </div>

              <h3 style={{ margin: "20px 0 4px", fontSize: 16 }}>Subscribe Newsletter</h3>
              <div style={{ fontSize: 11.5, color: "rgba(255,255,255,0.75)", marginBottom: 10 }}>Get the latest updates &amp; offers.</div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newsletterEmail.trim()) return;
                  setNewsletterMsg("✅ Newsletter সাবস্ক্রাইব হয়েছে!");
                  setNewsletterEmail("");
                }}
                style={{ display: "flex", background: "#fff", borderRadius: 9999, padding: 4, gap: 6 }}
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Your Email Address"
                  style={{ flex: 1, border: 0, outline: "none", padding: "6px 12px", fontSize: 12, color: forest, background: "transparent" }}
                />
                <button type="submit" className="ibro-glass-3d-btn" style={{ width: 34, height: 34, padding: 0, fontWeight: 700 }}>
                  ➤
                </button>
              </form>
              {newsletterMsg && <div style={{ marginTop: 8, fontSize: 11.5, color: gold }}>{newsletterMsg}</div>}
            </div>
          </div>

          <div style={{ borderTop: "1px solid rgba(255,255,255,0.14)", marginTop: 26, paddingTop: 14, display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10, fontSize: 11.5, color: "rgba(255,255,255,0.75)" }}>
            <span>© 2026 {settings.siteName || "IBRO Fashion House"}. All rights reserved.</span>
            <span>Privacy Policy  |  Terms &amp; Conditions</span>
          </div>
        </footer>
      </div>

      {/* Product Details Modal (2nd image layout) */}
      {activeProduct && modalSelection && (
        <div className="ibro-modal-backdrop" onClick={() => setActiveProduct(null)}>
          <div className="ibro-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E5DEC9", paddingBottom: 12, marginBottom: 18 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#5B6E66" }}>
                Product Details Page · <span style={{ color: forest }}>SKU: {activeProduct.sku}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                className="ibro-glass-3d-btn"
                style={{ padding: "5px 12px", fontSize: 12 }}
              >
                ✕ Close
              </button>
            </div>

            <div className="ibro-detail-grid">
              {/* Left: Thumbnails + Main Image + Zoom */}
              <div style={{ display: "flex", gap: 10 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {(modalImages.length > 0 ? modalImages : [""]).map((imgUrl, i) => (
                    <button
                      type="button"
                      key={`${imgUrl}-${i}`}
                      onClick={() => {
                        setActiveImgIndex(i);
                        setZoomed(false);
                      }}
                      style={{
                        width: 56,
                        height: 68,
                        borderRadius: 12,
                        overflow: "hidden",
                        padding: 0,
                        border: activeImgIndex === i ? `2px solid ${forest}` : "1px solid #DDD5C4",
                        background: "#fff",
                        cursor: "pointer",
                      }}
                    >
                      {imgUrl && (
                        <img
                          src={withCacheBust(imgUrl, dataVersion)}
                          alt={`${activeProduct.name} ${i + 1}`}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      )}
                    </button>
                  ))}
                </div>

                <div style={{ position: "relative", flex: 1, aspectRatio: "3 / 4", borderRadius: 20, overflow: "hidden", background: "#fff", border: "1px solid #E5DEC9" }}>
                  {modalImages[activeImgIndex] && (
                    <img
                      src={withCacheBust(modalImages[activeImgIndex], dataVersion)}
                      alt={activeProduct.name}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        transform: zoomed ? "scale(1.65)" : "scale(1)",
                        transition: "transform 0.25s ease",
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="ibro-glass-3d-btn"
                    style={{ position: "absolute", bottom: 12, left: "50%", transform: "translateX(-50%)", padding: "6px 14px", fontSize: 11.5 }}
                  >
                    🔍 {zoomed ? "Reset Zoom" : "Zoom"}
                  </button>
                </div>
              </div>

              {/* Middle: Info, Price, Size, Color, CTAs */}
              <div>
                <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, margin: 0, color: forest }}>
                  {activeProduct.name}
                </h2>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12 }}>
                  <span style={{ color: gold, fontWeight: 700 }}>
                    {"★".repeat(Math.round(modalRating.avg))} {modalRating.avg}
                  </span>
                  <span style={{ color: "#5B6E66" }}>({modalRating.count || 628} reviews)</span>
                  <span style={{ color: "#065F46", fontWeight: 700 }}>✓ Verified</span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14 }}>
                  <strong style={{ fontSize: 28, color: forest }}>
                    ৳{toNum(activeProduct.price, 0).toLocaleString("en-BD")}
                  </strong>
                  {toNum(activeProduct.compare_at_price, 0) > toNum(activeProduct.price, 0) && (
                    <>
                      <span style={{ fontSize: 14, color: "#9CA3AF", textDecoration: "line-through" }}>
                        ৳{toNum(activeProduct.compare_at_price, 0).toLocaleString("en-BD")}
                      </span>
                      <span style={{ background: "#DCFCE7", color: "#166534", padding: "3px 10px", borderRadius: 9999, fontSize: 11, fontWeight: 700 }}>
                        {Math.round(
                          ((toNum(activeProduct.compare_at_price, 0) - toNum(activeProduct.price, 0)) /
                            toNum(activeProduct.compare_at_price, 1)) *
                            100
                        )}
                        % OFF
                      </span>
                    </>
                  )}
                </div>

                <div style={{ marginTop: 18 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Size:</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {(activeProduct.sizes || ["S", "M", "L", "XL", "XXL"]).map((sz) => (
                      <button
                        type="button"
                        key={sz}
                        onClick={() =>
                          setSelectedVariants((prev) => ({
                            ...prev,
                            [activeProduct.id]: { ...modalSelection, size: sz },
                          }))
                        }
                        style={{
                          minWidth: 44,
                          padding: "7px 12px",
                          borderRadius: 10,
                          border: modalSelection.size === sz ? `2px solid ${forest}` : "1px solid #DDD5C4",
                          background: modalSelection.size === sz ? forest : "#fff",
                          color: modalSelection.size === sz ? "#fff" : forest,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>
                    Color: <span style={{ fontWeight: 500, color: "#5B6E66" }}>{modalSelection.color}</span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {(activeProduct.colors || ["Forest Green", "Maroon", "Blue"]).map((clr) => (
                      <button
                        type="button"
                        key={clr}
                        title={clr}
                        onClick={() =>
                          setSelectedVariants((prev) => ({
                            ...prev,
                            [activeProduct.id]: { ...modalSelection, color: clr },
                          }))
                        }
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 9999,
                          background: getColorHex(clr),
                          border: modalSelection.color === clr ? `3px solid ${gold}` : "1px solid rgba(0,0,0,0.2)",
                          cursor: "pointer",
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 22 }}>
                  <button
                    type="button"
                    disabled={toNum(activeProduct.stock, 0) <= 0}
                    onClick={() => addToBag(activeProduct, false)}
                    className="ibro-glass-3d-btn"
                    style={{ padding: "12px 14px", fontSize: 13 }}
                  >
                    🛒 Add to Cart
                  </button>
                  <button
                    type="button"
                    disabled={toNum(activeProduct.stock, 0) <= 0}
                    onClick={() => addToBag(activeProduct, true)}
                    className="ibro-gold-3d-btn"
                    style={{ padding: "12px 14px", fontSize: 13 }}
                  >
                    ⚡ Buy Now
                  </button>
                </div>
              </div>

              {/* Right: Delivery Info + Share Product */}
              <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
                <div style={{ background: "#fff", border: "1px solid #E5DEC9", borderRadius: 20, padding: 16, display: "grid", gap: 12 }}>
                  <strong style={{ fontSize: 14 }}>Delivery Info</strong>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <span>🚚</span>
                    <div style={{ fontSize: 12 }}>
                      <strong>Home Delivery</strong>
                      <div style={{ color: "#5B6E66" }}>2-5 Working Days</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <span>💵</span>
                    <div style={{ fontSize: 12 }}>
                      <strong>Cash on Delivery</strong>
                      <div style={{ color: "#5B6E66" }}>Available</div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <span>↺</span>
                    <div style={{ fontSize: 12 }}>
                      <strong>Easy Return</strong>
                      <div style={{ color: "#5B6E66" }}>Within 7 Days</div>
                    </div>
                  </div>
                </div>

                <div style={{ background: "#fff", border: "1px solid #E5DEC9", borderRadius: 20, padding: 16 }}>
                  <strong style={{ fontSize: 14, display: "block", marginBottom: 10 }}>Share Product</strong>
                  <div style={{ display: "flex", gap: 8 }}>
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ibro-social-btn"
                      style={{ background: "#1877F2" }}
                    >
                      f
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(activeProduct.name)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ibro-social-btn"
                      style={{ background: "#25D366" }}
                    >
                      W
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/product/${activeProduct.slug || activeProduct.id}` : "";
                        navigator.clipboard?.writeText(shareUrl).catch(() => null);
                        setCopiedShare(true);
                        setTimeout(() => setCopiedShare(false), 1600);
                      }}
                      className="ibro-social-btn"
                      style={{ background: "#6B7280", cursor: "pointer" }}
                    >
                      {copiedShare ? "✓" : "🔗"}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Tabs: Description / Specifications / Reviews */}
            <div className="ibro-detail-bottom">
              <div style={{ background: "#fff", border: "1px solid #E5DEC9", borderRadius: 20, padding: 18 }}>
                <div style={{ display: "flex", gap: 20, borderBottom: "1px solid #E5DEC9", paddingBottom: 10, fontSize: 13, fontWeight: 700 }}>
                  {(["description", "specifications", "reviews"] as const).map((tKey) => (
                    <button
                      type="button"
                      key={tKey}
                      onClick={() => setDetailTab(tKey)}
                      style={{
                        background: "transparent",
                        border: 0,
                        borderBottom: detailTab === tKey ? `2px solid ${forest}` : "2px solid transparent",
                        color: detailTab === tKey ? forest : "#6B7280",
                        paddingBottom: 6,
                        cursor: "pointer",
                        fontWeight: 700,
                      }}
                    >
                      {tKey === "description"
                        ? "Description"
                        : tKey === "specifications"
                        ? "Specifications"
                        : `Reviews (${modalReviews.length || 628})`}
                    </button>
                  ))}
                </div>

                {detailTab === "description" && (
                  <div style={{ marginTop: 14, fontSize: 13, lineHeight: 1.7 }}>
                    <p style={{ margin: 0 }}>
                      {activeProduct.description ||
                        "Premium fashion piece with modern design. Perfect for any occasion."}
                    </p>
                    <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "#065F46", fontWeight: 600 }}>
                      <li>✓ Premium Fabric &amp; Finish</li>
                      <li>✓ Modern Fit</li>
                      <li>✓ Comfortable Wear</li>
                    </ul>
                  </div>
                )}

                {detailTab === "specifications" && (
                  <div style={{ marginTop: 14, fontSize: 12.5, display: "grid", gap: 6 }}>
                    <div><strong>Category:</strong> {activeProduct.category}</div>
                    <div><strong>Gender:</strong> {activeProduct.gender}</div>
                    <div><strong>SKU:</strong> {activeProduct.sku}</div>
                    <div><strong>Sizes:</strong> {(activeProduct.sizes || ["M"]).join(", ")}</div>
                    <div><strong>Colors:</strong> {(activeProduct.colors || ["Default"]).join(", ")}</div>
                    <div><strong>Stock:</strong> {toNum(activeProduct.stock, 0)} pcs</div>
                  </div>
                )}

                {detailTab === "reviews" && (
                  <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
                    {modalReviews.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: "#5B6E66" }}>
                        Verified customers rate this product {modalRating.avg}/5.
                      </div>
                    ) : (
                      modalReviews.map((rv) => (
                        <div key={rv.id} style={{ padding: 10, borderRadius: 12, background: "#FAF9F5", border: "1px solid #E5DEC9", fontSize: 12 }}>
                          <strong>{rv.customer_name}</strong> · <span style={{ color: gold }}>{"★".repeat(rv.rating)}</span>
                          <p style={{ margin: "4px 0 0" }}>{rv.comment}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div style={{ background: "#FFFDF7", border: "1px solid #E5DEC9", borderRadius: 20, padding: 18, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <strong style={{ fontSize: 13 }}>Need Full Page View?</strong>
                  <p style={{ margin: "6px 0 0", fontSize: 12, color: "#5B6E66" }}>
                    Open dedicated product URL for direct sharing.
                  </p>
                </div>
                <Link
                  href={`/product/${activeProduct.slug || activeProduct.id}`}
                  className="ibro-glass-3d-btn"
                  style={{ textAlign: "center", textDecoration: "none", padding: "9px 14px", fontSize: 12 }}
                >
                  Open Product Page →
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Drawer */}
      {checkoutOpen && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)", display: "flex", justifyContent: "flex-end" }}
          onClick={() => setCheckoutOpen(false)}
        >
          <div style={{ background: "#fff", width: "100%", maxWidth: 440, height: "100%", overflowY: "auto", padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E5DEC9", paddingBottom: 12 }}>
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, margin: 0 }}>Shopping Bag &amp; Checkout</h2>
              <button type="button" onClick={() => setCheckoutOpen(false)} style={{ background: "transparent", border: 0, fontSize: 16, cursor: "pointer" }}>✕</button>
            </div>

            {orderSuccess ? (
              <div style={{ marginTop: 18, padding: 16, borderRadius: 16, background: "#ECFDF5", border: "1px solid #A7F3D0", fontSize: 12 }}>
                <div style={{ fontWeight: 700, color: "#065F46" }}>✅ অর্ডার সফলভাবে জমা হয়েছে! ({orderSuccess.orderNumber})</div>
                <div style={{ marginTop: 6 }}>Customer: <strong>{orderSuccess.customerName}</strong> ({orderSuccess.phone})</div>
                <div>Address: {orderSuccess.address}</div>
                <ul style={{ paddingLeft: 16, margin: "8px 0" }}>
                  {orderSuccess.items.map((it, i) => (
                    <li key={i}>{it.name} [ID: {it.sku}] — {it.size}, {it.color} × {it.quantity}</li>
                  ))}
                </ul>
                <div>
                  {orderSuccess.paymentMethod} Advance: <strong>৳{orderSuccess.advance}</strong> · Due: <strong>৳{orderSuccess.due}</strong> · TrxID: <strong>{orderSuccess.transactionId}</strong>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOrderSubmit} style={{ marginTop: 14, display: "grid", gap: 10 }}>
                {cart.length === 0 ? (
                  <p style={{ fontSize: 12, color: "#6B7280" }}>আপনার ব্যাগ খালি।</p>
                ) : (
                  cart.map((item, idx) => (
                    <div key={`${item.productId}-${item.size}-${item.color}`} style={{ padding: 10, borderRadius: 12, background: "#FAF9F5", border: "1px solid #E5DEC9", fontSize: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <div>
                          <strong>{item.name}</strong>
                          <div style={{ fontSize: 10, color: "#5B6E66" }}>ID: <strong>{item.sku}</strong> · {item.size}, {item.color}</div>
                        </div>
                        <strong>৳{toNum(item.price, 0) * toNum(item.quantity, 0)}</strong>
                      </div>
                      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                        <button type="button" onClick={() => updateQty(idx, -1)}>-</button>
                        <span>{item.quantity}</span>
                        <button type="button" onClick={() => updateQty(idx, 1)}>+</button>
                      </div>
                    </div>
                  ))
                )}

                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="কাস্টমারের নাম *" style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD5C4" }} />
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="মোবাইল নম্বর *" style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD5C4" }} />
                <select value={deliveryZone} onChange={(e) => setDeliveryZone(e.target.value as "inside" | "outside")} style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD5C4", background: "#fff" }}>
                  <option value="inside">ঢাকার ভিতরে (৳{toNum(settings.deliveryFeeInsideDhaka, 60)})</option>
                  <option value="outside">ঢাকার বাইরে (৳{toNum(settings.deliveryFeeOutsideDhaka, 120)})</option>
                </select>
                <textarea required rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="সম্পূর্ণ ঠিকানা *" style={{ padding: 10, borderRadius: 10, border: "1px solid #DDD5C4" }} />

                <div style={{ padding: 12, borderRadius: 14, background: "#FAF9F5", border: "1px solid #E5DEC9", fontSize: 12, display: "grid", gap: 8 }}>
                  <strong>অগ্রিম পেমেন্ট (bKash / Nagad / Rocket)</strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                      <button type="button" key={m} onClick={() => setPaymentMethod(m)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #DDD5C4", background: paymentMethod === m ? forest : "#fff", color: paymentMethod === m ? "#fff" : forest, cursor: "pointer" }}>
                        {m}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <span>{paymentMethod} Number: <strong>{merchantNumber}</strong> · Advance: <strong>৳{requiredAdvance}</strong></span>
                    <button type="button" onClick={handleCopyMerchant} style={{ padding: "3px 8px", borderRadius: 6, border: "1px solid #DDD5C4", background: "#fff", fontSize: 10.5, cursor: "pointer" }}>
                      {copiedNumber ? "✓ Copied" : "Copy"}
                    </button>
                  </div>
                  <input required value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} placeholder="Sender Number" style={{ padding: 8, borderRadius: 8, border: "1px solid #DDD5C4", background: "#fff" }} />
                  <input required value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder="Transaction ID (TrxID)" style={{ padding: 8, borderRadius: 8, border: "1px solid #DDD5C4", background: "#fff" }} />
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
                  <span>Subtotal: ৳{subtotal} + Delivery: ৳{deliveryFee}</span>
                  <span>Total: ৳{grandTotal}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "#5B6E66" }}>
                  <span>Advance: ৳{requiredAdvance}</span>
                  <span>Due on Delivery: ৳{dueAmount}</span>
                </div>

                {orderError && <div style={{ color: "#DC2626", fontSize: 12 }}>{orderError}</div>}

                <button type="submit" disabled={submitting || cart.length === 0} className="ibro-glass-3d-btn" style={{ padding: 12, fontSize: 12 }}>
                  {submitting ? "অর্ডার প্রসেস হচ্ছে..." : `অগ্রিম ৳${requiredAdvance} পরিশোধ সাপেক্ষে অর্ডার সম্পন্ন করুন`}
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
        className="ibro-glass-3d-btn"
        style={{ position: "fixed", bottom: 20, right: 20, zIndex: 40, background: "linear-gradient(145deg, #2EE676, #1DA851)", color: "#fff", padding: "10px 16px", fontSize: 12, textDecoration: "none", boxShadow: "0 10px 24px rgba(29,168,81,0.35)" }}
      >
        💬 WhatsApp Support
      </a>
    </main>
  );
}
