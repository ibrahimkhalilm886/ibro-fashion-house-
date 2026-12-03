"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_PRODUCTS,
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
  password_text: string;
  avatar_url?: string;
  address?: string;
  role?: string;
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
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<ProductItem[]>(DEFAULT_PRODUCTS);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, { size: string; color: string }>
  >({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [dataVersion, setDataVersion] = useState<number>(Date.now());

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

  const [discountBanner, setDiscountBanner] = useState<BannerConfig>({
    id: "discount_banner",
    media_type: "image",
    media_url:
      "https://images.unsplash.com/photo-1445205170230-053b83016050?w=1200",
    subtitle: "SPECIAL OFFER",
    title: "Up to 50% Off",
    description:
      "Refresh your wardrobe with our exclusive seasonal sale across curated essentials.",
    button_text: "Shop Sale",
    button_link: "#shop",
    is_active: true,
  });

  // Customer Profile & Account States
  const [currentUser, setCurrentUser] = useState<CustomerProfile | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<"details" | "orders">("details");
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
  const [regAddress, setRegAddress] = useState("");
  const [regPassword, setRegPassword] = useState("");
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

  // Product Reviews States
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewModalProduct, setReviewModalProduct] =
    useState<ProductItem | null>(null);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState<string>("");
  const [reviewMessage, setReviewMessage] = useState<string>("");

  // Checkout States
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryZone, setDeliveryZone] = useState<"inside" | "outside">("inside");
  const [paymentMethod, setPaymentMethod] = useState<"bKash" | "Nagad" | "Rocket">(
    "bKash"
  );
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
    setProfileModalOpen(true);
  };

  const completePendingRedirectAfterAuth = (user: CustomerProfile) => {
    const productToAdd = pendingProductAfterAuth;
    const productToReview = pendingReviewProductAfterAuth;
    const shouldOpenBag = openCheckoutAfterAuth;

    setPendingProductAfterAuth(null);
    setPendingReviewProductAfterAuth(null);
    setOpenCheckoutAfterAuth(false);
    setProfileModalOpen(false);

    if (productToAdd && productToAdd.stock > 0) {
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
      setCustomerName(user.full_name || "");
      setPhone(user.phone || "");
      if (user.address) setAddress(user.address);
      setCheckoutOpen(true);
      return;
    }

    if (productToReview) {
      setReviewMessage("");
      setReviewModalProduct(productToReview);
    }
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
        // Ignore storage parse error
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
        let gotFreshSettings = false;

        if (sRes && sRes.ok) {
          const sData = await sRes.json();
          if (sData.settings) {
            mergedSettings = { ...mergedSettings, ...sData.settings };
            gotFreshSettings = true;
          }
        }

        if (!gotFreshSettings) {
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

        let gotFreshProducts = false;
        if (pRes && pRes.ok) {
          const pData = await pRes.json();
          if (pData.configured && Array.isArray(pData.products)) {
            gotFreshProducts = true;
            if (active) {
              setProducts(pData.products);
              localStorage.setItem(
                "ibro_store_products",
                JSON.stringify(pData.products)
              );
            }
          }
        }

        if (!gotFreshProducts) {
          const localProducts = localStorage.getItem("ibro_store_products");
          if (localProducts && active) {
            setProducts(JSON.parse(localProducts));
          }
        }

        const supabase = getSupabaseClient();
        if (supabase) {
          const { data: bannerRows } = await supabase
            .from("site_banners")
            .select("*");
          if (Array.isArray(bannerRows) && active) {
            const heroRow = bannerRows.find((b) => b.id === "hero_banner");
            const discRow = bannerRows.find((b) => b.id === "discount_banner");
            if (heroRow) setHeroBanner(heroRow);
            if (discRow) setDiscountBanner(discRow);
          }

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
        // Fallback already applied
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
        const res = await fetch(`/api/orders?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.orders)) {
            const matchedRemote = data.orders.filter(
              (o: any) =>
                o.phone === currentUser.phone ||
                (o.customer_email &&
                  o.customer_email.toLowerCase() ===
                    currentUser.email.toLowerCase()) ||
                (o.customer_id && o.customer_id === currentUser.id)
            );
            setCustomerOrders(matchedRemote);
            return;
          }
        }

        const localOrders: OrderRecord[] = JSON.parse(
          localStorage.getItem("ibro_store_orders") || "[]"
        );
        const matchedLocal = localOrders.filter(
          (o: any) =>
            o.phone === currentUser.phone ||
            (o.customer_email &&
              o.customer_email.toLowerCase() ===
                currentUser.email.toLowerCase()) ||
            (o.customer_id && o.customer_id === currentUser.id)
        );
        setCustomerOrders(matchedLocal);
      } catch {
        // Keep current orders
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

    if (
      sAny.discountBannerUrl ||
      typeof sAny.showDiscountBanner === "boolean"
    ) {
      const isDiscVideo =
        sAny.discountMediaType === "video" ||
        /\.(mp4|webm|ogg)(\?|$)/i.test(sAny.discountBannerUrl || "");
      setDiscountBanner((prev) => ({
        ...prev,
        media_type: isDiscVideo ? "video" : "image",
        media_url: sAny.discountBannerUrl || prev.media_url,
        title: sAny.discountBannerTitle || prev.title,
        subtitle: sAny.discountBannerSubtitle || prev.subtitle,
        description: sAny.discountBannerDescription || prev.description,
        is_active:
          typeof sAny.showDiscountBanner === "boolean"
            ? sAny.showDiscountBanner
            : prev.is_active,
      }));
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--primary", settings.primaryColor || "#203746");
    root.style.setProperty("--accent-bg", settings.accentBgColor || "#dcebf0");
    root.style.setProperty("--page-bg", settings.pageBgColor || "#fbfcfa");

    if (settings.fontFamily === "Hind Siliguri + Playfair Display") {
      root.style.setProperty("--font-body", "'Hind Siliguri', sans-serif");
      root.style.setProperty("--font-heading", "'Playfair Display', serif");
    } else if (settings.fontFamily === "Inter + Cormorant Garamond") {
      root.style.setProperty("--font-body", "'Inter', sans-serif");
      root.style.setProperty("--font-heading", "'Cormorant Garamond', serif");
    } else {
      root.style.setProperty("--font-body", "'DM Sans', sans-serif");
      root.style.setProperty("--font-heading", "'Playfair Display', serif");
    }
  }, [settings]);

  const activeProducts = products.filter((p) => p.active);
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
      if (pReviews.length === 0) return { avg: 4.9, count: 0, list: [] };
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
    if (p.stock <= 0) return;

    if (!currentUser) {
      redirectToCreateProfile({
        message:
          "অর্ডার করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন। প্রোফাইল তৈরি হলেই ব্যাগে প্রোডাক্ট যুক্ত হয়ে অর্ডার করতে পারবেন।",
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

  const handleCustomerRegister = async (e: React.FormEvent) => {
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

    if (regPassword.length < 4) {
      setAuthError("পাসওয়ার্ড অন্তত ৪ অক্ষরের হতে হবে।");
      return;
    }

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPhone = regPhone.trim();

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: existingRemote } = await supabase
        .from("customer_profiles")
        .select("id, email, phone")
        .or(`email.eq.${cleanEmail},phone.eq.${cleanPhone}`)
        .maybeSingle();

      if (existingRemote) {
        setAuthError(
          "এই ইমেইল বা ফোন নাম্বার দিয়ে আগেই প্রোফাইল তৈরি করা আছে। অনুগ্রহ করে Login করুন।"
        );
        return;
      }
    }

    const existing: CustomerProfile[] = JSON.parse(
      localStorage.getItem("ibro_customers") || "[]"
    );
    const duplicate = existing.find(
      (c) => c.email.toLowerCase() === cleanEmail || c.phone === cleanPhone
    );
    if (duplicate) {
      setAuthError(
        "এই ইমেইল বা ফোন নাম্বার দিয়ে আগেই প্রোফাইল তৈরি করা আছে। অনুগ্রহ করে Login করুন।"
      );
      return;
    }

    const newProfile: CustomerProfile = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `cust-${Date.now()}`,
      full_name: regName.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      address: regAddress.trim(),
      role: "customer",
      password_text: regPassword,
      avatar_url: "",
    };

    try {
      await saveCustomerToStore(newProfile);
      syncProfileForm(newProfile);
      setProfileTab("details");
      setRegName("");
      setRegEmail("");
      setRegPhone("");
      setRegAddress("");
      setRegPassword("");
      completePendingRedirectAfterAuth(newProfile);
    } catch (err: any) {
      setAuthError(
        err?.message || "Supabase-এ প্রোফাইল সেভ করতে সমস্যা হয়েছে।"
      );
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
              c.phone === authIdentifier.trim()) &&
            c.password_text === authPassword
        ) || null;
    }

    if (!matched) {
      setAuthError("ইমেইল/ফোন নাম্বার অথবা পাসওয়ার্ড সঠিক নয়।");
      return;
    }

    syncProfileForm(matched);
    localStorage.setItem("ibro_active_customer", JSON.stringify(matched));
    setProfileTab("details");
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
        // Fallback below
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
      setAuthMessage("প্রোফাইল পিকচার আপডেট হয়েছে!");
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

    if (!editName.trim() || !editPhone.trim()) {
      setAuthError("নাম এবং ফোন নাম্বার ফাঁকা রাখা যাবে না।");
      return;
    }

    const updated: CustomerProfile = {
      ...currentUser,
      full_name: editName.trim(),
      phone: editPhone.trim(),
      address: editAddress.trim(),
      password_text: editPassword.trim() || currentUser.password_text,
      avatar_url: editAvatarUrl || currentUser.avatar_url,
    };

    try {
      await saveCustomerToStore(updated);
      syncProfileForm(updated);
      setDataVersion(Date.now());
      setAuthMessage("প্রোফাইলের তথ্য সফলভাবে সেভ হয়েছে!");
    } catch (err: any) {
      setAuthError(err?.message || "প্রোফাইল আপডেট করতে সমস্যা হয়েছে।");
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCustomerOrders([]);
    setProfileTab("details");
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
        message:
          "রেটিং বা কমেন্ট দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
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
        message:
          "অর্ডার সম্পন্ন করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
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
      setOrderError(
        "অর্ডার সম্পন্ন করতে যে নম্বর থেকে টাকা পাঠিয়েছেন এবং Transaction ID অবশ্যই দিতে হবে।"
      );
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

  const colorDotMap: Record<string, string> = {
    Black: "#1E1E1E",
    White: "#F4F4F4",
    Navy: "#1D3557",
    Blue: "#3B6E8C",
    "Sky Blue": "#69A7C9",
    Red: "#B84A4A",
    Pink: "#D49A9A",
    Beige: "#D8C7B8",
    Brown: "#6E4F3A",
    Green: "#3A6B5C",
    Sage: "#8FA89B",
    Olive: "#6B705C",
    Cream: "#F3ECE0",
    Charcoal: "#36454F",
    Sand: "#C2B280",
    Khaki: "#C3B091",
    Grey: "#8E9299",
  };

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
          <a className="logo flex items-center gap-2.5 shrink-0" href="#">
            {settings.logoUrl ? (
              <img
                src={withCacheBust(settings.logoUrl, dataVersion)}
                alt={settings.siteName}
                style={{
                  width: "36px",
                  height: "36px",
                  minWidth: "36px",
                  minHeight: "36px",
                  maxWidth: "36px",
                  maxHeight: "36px",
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
              onClick={() => setFilter("All")}
              className="hover:text-[#9E6B6B] transition"
            >
              Shop
            </a>
            <a
              href="#shop"
              onClick={() => setFilter("Men")}
              className="hover:text-[#9E6B6B] transition"
            >
              Men
            </a>
            <a
              href="#shop"
              onClick={() => setFilter("Women")}
              className="hover:text-[#9E6B6B] transition"
            >
              Women
            </a>
            {discountBanner.is_active && (
              <a
                href="#special-offer"
                className="hover:text-[#9E6B6B] transition"
              >
                Offers
              </a>
            )}
            <a
              href="/admin"
              className="hover:text-[#9E6B6B] transition font-medium"
            >
              Admin
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center bg-white border border-[#E5D8CE] rounded-full px-3 py-1">
              <input
                type="text"
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-28 md:w-36 text-xs bg-transparent focus:outline-none text-[#26211F]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-[11px] text-[#7E7068] hover:text-[#26211F] ml-1 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSearchBar((prev) => !prev)}
              aria-label="Search"
              className="sm:hidden p-2 rounded-full hover:bg-[#F3EAE4] text-[#3A322E] transition cursor-pointer"
            >
              🔍
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthMessage("");
                setPendingProductAfterAuth(null);
                setPendingReviewProductAfterAuth(null);
                setOpenCheckoutAfterAuth(false);
                if (!currentUser) setAuthMode("register");
                setProfileTab("details");
                setProfileModalOpen(true);
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#E5D8CE] bg-white hover:bg-[#F7EFEA] text-xs font-medium text-[#26211F] transition cursor-pointer"
            >
              {currentUser?.avatar_url ? (
                <img
                  src={withCacheBust(currentUser.avatar_url, dataVersion)}
                  alt={currentUser.full_name}
                  style={{
                    width: "24px",
                    height: "24px",
                    minWidth: "24px",
                    minHeight: "24px",
                    maxWidth: "24px",
                    maxHeight: "24px",
                    objectFit: "cover",
                    borderRadius: "9999px",
                  }}
                />
              ) : (
                <span>👤</span>
              )}
              <span className="max-w-[95px] truncate">
                {currentUser ? currentUser.full_name : "Create Profile"}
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

        {showSearchBar && (
          <div className="border-t border-[#EFE6DF] bg-[#FCF9F7] px-4 md:px-8 py-3">
            <div className="max-w-3xl mx-auto flex items-center gap-2">
              <input
                type="text"
                placeholder="Search products, category or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full px-4 py-2 rounded-full border border-[#DFD1C7] bg-white text-sm focus:outline-none focus:border-[#9E6B6B]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-xs text-[#7E7068] hover:text-[#26211F] px-2 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {heroBanner.is_active && (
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
                {heroBanner.subtitle || settings.heroBadge || "NEW COLLECTION"}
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
                <span className="text-lg font-serif">{cat.name.slice(0, 1)}</span>
              </div>
              <span className="text-xs md:text-sm font-medium text-[#2E2724] group-hover:text-[#9E6B6B]">
                {cat.name}
              </span>
              <span className="text-[11px] text-[#8C7D74]">Shop Now →</span>
            </button>
          ))}
        </div>
      </section>

      <section id="shop" className="shop max-w-7xl mx-auto px-4 md:px-8 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <div>
            <small className="text-[11px] uppercase tracking-[0.2em] text-[#8A6A62] font-semibold">
              CURATED FOR YOU · BEST SELLERS
            </small>
            <h2 className="mt-1 font-serif text-3xl md:text-4xl text-[#26211F]">
              Most Loved <i className="italic font-normal">Styles.</i>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {shown.map((p) => {
            const sel = getProductSelection(p);
            const isOut = p.stock <= 0;
            const isWished = wishlist.includes(p.id);
            const stats = getProductRatingStats(p.id);
            const discountPct =
              p.compare_at_price && p.compare_at_price > p.price
                ? Math.round(
                    ((p.compare_at_price - p.price) / p.compare_at_price) * 100
                  )
                : null;
            const imgSrc = withCacheBust(
              p.image_urls?.[0] ||
                "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=700",
              dataVersion
            );

            return (
              <article
                key={p.id}
                className="group bg-white rounded-2xl border border-[#EFE6DF] overflow-hidden flex flex-col justify-between transition hover:shadow-md"
              >
                <div>
                  <div className="relative aspect-[3/4] bg-[#F7F2EE] overflow-hidden">
                    <img
                      src={imgSrc}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    {discountPct && (
                      <span className="absolute top-3 left-3 bg-[#9E6B6B] text-white text-[11px] font-semibold px-2.5 py-1 rounded-full">
                        -{discountPct}%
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
                      {p.gender} · {p.category} ·{" "}
                      <span className="opacity-80">{p.sku}</span>
                    </small>
                    <h3 className="mt-1 font-serif text-base font-medium text-[#26211F] line-clamp-1">
                      {p.name}
                    </h3>

                    <div className="mt-1.5 flex items-center gap-2">
                      <b className="text-sm font-bold text-[#26211F]">
                        ৳{Number(p.price).toLocaleString("en-BD")}
                      </b>
                      {p.compare_at_price && p.compare_at_price > p.price ? (
                        <span className="compare-price text-xs text-[#9C8E85] line-through">
                          ৳{Number(p.compare_at_price).toLocaleString("en-BD")}
                        </span>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenReviewModal(p)}
                      className="mt-1.5 flex items-center gap-1.5 text-xs text-[#6E6058] hover:text-[#9E6B6B] cursor-pointer"
                    >
                      <span className="text-[#D49B35]">
                        {"★".repeat(Math.round(stats.avg))}
                        {"☆".repeat(5 - Math.round(stats.avg))}
                      </span>
                      <span>
                        (
                        {stats.count > 0
                          ? `${stats.avg} · ${stats.count}`
                          : "Rate & Review"}
                        )
                      </span>
                    </button>

                    {p.colors && p.colors.length > 0 && (
                      <div className="mt-2.5 flex items-center gap-1.5">
                        {p.colors.map((clr) => (
                          <button
                            type="button"
                            key={clr}
                            title={clr}
                            onClick={() =>
                              setSelectedVariants((prev) => ({
                                ...prev,
                                [p.id]: { ...sel, color: clr },
                              }))
                            }
                            className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                              sel.color === clr
                                ? "ring-2 ring-offset-1 ring-[#9E6B6B]"
                                : "border-[#D5C9C0]"
                            }`}
                            style={{
                              backgroundColor: colorDotMap[clr] || "#C8B8AD",
                            }}
                          />
                        ))}
                      </div>
                    )}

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
      </section>

      {discountBanner.is_active && (
        <section
          id="special-offer"
          className="max-w-7xl mx-auto px-4 md:px-8 pb-12"
        >
          <div className="rounded-3xl overflow-hidden bg-[#F5ECE8] border border-[#EADAD3] grid grid-cols-1 md:grid-cols-2 items-center">
            <div className="p-8 md:p-12">
              <span className="text-[11px] uppercase tracking-[0.22em] text-[#9E6B6B] font-semibold">
                {discountBanner.subtitle || "SPECIAL OFFER"}
              </span>
              <h2 className="mt-2 font-serif text-3xl md:text-5xl text-[#26211F]">
                {discountBanner.title || "Up to 50% Off"}
              </h2>
              <p className="mt-3 text-sm text-[#594E48] leading-relaxed">
                {discountBanner.description}
              </p>
              <a
                href={discountBanner.button_link || "#shop"}
                className="mt-6 inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition"
              >
                {discountBanner.button_text || "Shop Sale"} →
              </a>
            </div>
            <div className="h-64 md:h-80 w-full overflow-hidden">
              {discountBanner.media_type === "video" ? (
                <video
                  key={withCacheBust(discountBanner.media_url, dataVersion)}
                  src={withCacheBust(discountBanner.media_url, dataVersion)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={withCacheBust(discountBanner.media_url, dataVersion)}
                  alt={discountBanner.title || "Special Offer"}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          </div>
        </section>
      )}

      {settings.showStorySection && (
        <section className="story bg-[#F5F0EC] border-t border-[#EAE0D8] py-14 px-6 text-center">
          <div className="max-w-2xl mx-auto">
            <small className="text-[11px] uppercase tracking-[0.2em] text-[#8A6A62] font-semibold">
              {settings.storyBadge}
            </small>
            <h2 className="mt-2 font-serif text-3xl md:text-4xl text-[#26211F]">
              {settings.storyTitleLine1}{" "}
              <i className="italic font-normal">{settings.storyTitleItalic}</i>
            </h2>
            <p className="mt-3 text-sm text-[#594E48] leading-relaxed">
              {settings.storyDescription}
            </p>
          </div>
        </section>
      )}

      <footer className="bg-[#FCF9F7] border-t border-[#EFE6DF] pt-10 pb-8 px-4 md:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-8 border-b border-[#EFE6DF] text-xs text-[#594E48]">
            <div>
              <strong className="block text-[#26211F]">
                Reliable Bangladesh Delivery
              </strong>
              <span>Fast courier dispatch</span>
            </div>
            <div>
              <strong className="block text-[#26211F]">Secure Advance</strong>
              <span>Verified mobile banking</span>
            </div>
            <div>
              <strong className="block text-[#26211F]">Easy Exchange</strong>
              <span>Size &amp; fit assistance</span>
            </div>
            <div>
              <strong className="block text-[#26211F]">24/7 Support</strong>
              <span>Direct WhatsApp &amp; phone</span>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6E6058]">
            <div>
              <b className="text-sm text-[#26211F] block">
                {settings.siteName} {settings.siteSubName}
              </b>
              <p className="mt-1">{settings.footerTagline}</p>
            </div>
            <div className="text-left sm:text-right">
              <p>About · Contact · Privacy · Shipping · Returns</p>
              <small className="block mt-1 opacity-75">
                © 2026 {settings.siteName} {settings.siteSubName}
              </small>
            </div>
          </div>
        </div>
      </footer>

      <a
        className="whatsapp-float fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-full bg-[#25D366] hover:bg-[#1EB958] text-white text-xs font-semibold shadow-lg transition"
        href={`https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(
          `আসসালামু আলাইকুম ${settings.siteName} ${settings.siteSubName}, আমি একটি অর্ডার সম্পর্কে জানতে চাই।`
        )}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        💬 WhatsApp Support
      </a>

      {/* Customer Profile & Account Modal */}
      {profileModalOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setProfileModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#EFE6DF] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3.5">
              <div>
                <h2 className="font-serif text-xl text-[#26211F]">
                  {currentUser ? "My Account & Profile" : "Customer Profile"}
                </h2>
                <p className="text-[11px] text-[#8C7D74]">
                  {currentUser
                    ? "প্রোফাইল তথ্য, ঠিকানা এবং আপনার অর্ডারসমূহ পরিচালনা করুন"
                    : "আগে প্রোফাইল তৈরি করুন, তারপর সহজেই অর্ডার ও রিভিউ দিন"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5EFEA] hover:bg-[#EAE0D9] text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {currentUser ? (
              <div className="mt-4">
                <div className="flex items-center gap-3.5 bg-[#FAF6F3] p-3.5 rounded-2xl border border-[#EFE6DF] mb-4">
                  <img
                    src={
                      editAvatarUrl || currentUser.avatar_url
                        ? withCacheBust(
                            editAvatarUrl || currentUser.avatar_url || "",
                            dataVersion
                          )
                        : "https://ui-avatars.com/api/?name=" +
                          encodeURIComponent(currentUser.full_name) +
                          "&background=F5EAE7&color=26211F"
                    }
                    alt={currentUser.full_name}
                    style={{
                      width: "56px",
                      height: "56px",
                      minWidth: "56px",
                      minHeight: "56px",
                      maxWidth: "56px",
                      maxHeight: "56px",
                      objectFit: "cover",
                      borderRadius: "9999px",
                      border: "1px solid #E5D8CE",
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-serif text-base font-medium text-[#26211F] truncate">
                      {currentUser.full_name}
                    </div>
                    <div className="text-xs text-[#6E6058] truncate">
                      {currentUser.email}
                    </div>
                    <div className="text-[11px] text-[#8C7D74]">
                      {currentUser.phone} · Saved Items: {wishlist.length}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 mb-4 bg-[#F7F2EE] p-1 rounded-full">
                  <button
                    type="button"
                    onClick={() => setProfileTab("details")}
                    className={`flex-1 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      profileTab === "details"
                        ? "bg-white text-[#26211F] shadow-sm"
                        : "text-[#6E6058] hover:text-[#26211F]"
                    }`}
                  >
                    Profile Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileTab("orders")}
                    className={`flex-1 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      profileTab === "orders"
                        ? "bg-white text-[#26211F] shadow-sm"
                        : "text-[#6E6058] hover:text-[#26211F]"
                    }`}
                  >
                    My Orders ({customerOrders.length})
                  </button>
                </div>

                {profileTab === "details" ? (
                  <form onSubmit={handleProfileSave} className="space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF6F3] p-3 rounded-xl border border-[#EFE6DF]">
                      <div>
                        <span className="block text-xs font-semibold text-[#26211F]">
                          প্রোফাইল ছবি পরিবর্তন করুন
                        </span>
                        <span className="text-[11px] text-[#8C7D74]">
                          {uploadingAvatar
                            ? "ছবি আপলোড হচ্ছে..."
                            : "JPG, PNG বা WebP ফাইল সিলেক্ট করুন"}
                        </span>
                      </div>
                      <label className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD1C7] hover:bg-[#F5EAE7] text-xs font-medium cursor-pointer">
                        Choose Photo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          পূর্ণ নাম *
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          মোবাইল নম্বর *
                        </label>
                        <input
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        ডিফল্ট ডেলিভারি ঠিকানা
                      </label>
                      <textarea
                        rows={2}
                        placeholder="বাসা/হোল্ডিং, রোড, এলাকা, জেলা"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        পাসওয়ার্ড পরিবর্তন (ঐচ্ছিক)
                      </label>
                      <input
                        type="text"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>

                    {authMessage && (
                      <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl font-medium">
                        {authMessage}
                      </p>
                    )}
                    {authError && (
                      <p className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl font-medium">
                        {authError}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2.5 pt-1">
                      <button
                        type="submit"
                        className="flex-1 py-2.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition cursor-pointer"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="px-4 py-2.5 rounded-full border border-[#DFD1C7] text-xs font-medium text-[#594E48] hover:bg-[#FAF6F3] transition cursor-pointer"
                      >
                        Logout
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {loadingOrders ? (
                      <p className="text-xs text-[#8C7D74] text-center py-6">
                        অর্ডার লোড হচ্ছে...
                      </p>
                    ) : customerOrders.length === 0 ? (
                      <div className="text-center py-8 bg-[#FAF6F3] rounded-2xl border border-[#EFE6DF] px-4">
                        <p className="text-xs text-[#6E6058]">
                          আপনার এই প্রোফাইল দিয়ে এখনো কোনো অর্ডার করা হয়নি।
                        </p>
                      </div>
                    ) : (
                      customerOrders.map((ord) => (
                        <div
                          key={ord.id || ord.order_number}
                          className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#EFE6DF] text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[#26211F]">
                              #{ord.order_number}
                            </strong>
                            <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E5D8CE] font-semibold text-[#9E6B6B]">
                              {ord.order_status}
                            </span>
                          </div>
                          <div className="text-[#594E48]">
                            Total: <strong>৳{Number(ord.total)}</strong> · Advance:{" "}
                            <strong>৳{Number(ord.advance_amount)}</strong> (
                            {ord.payment_method})
                          </div>
                          <div className="text-[11px] text-[#8C7D74]">
                            TrxID: {ord.transaction_id} · Address:{" "}
                            {ord.delivery_address}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4">
                {authMessage && (
                  <p className="mb-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl font-medium">
                    {authMessage}
                  </p>
                )}

                <div className="flex gap-2 mb-4 bg-[#F7F2EE] p-1 rounded-full">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setAuthError("");
                      setAuthMessage("");
                    }}
                    className={`flex-1 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      authMode === "register"
                        ? "bg-[#9E6B6B] text-white"
                        : "text-[#4B413C] hover:text-[#26211F]"
                    }`}
                  >
                    Create Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError("");
                      setAuthMessage("");
                    }}
                    className={`flex-1 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      authMode === "login"
                        ? "bg-[#9E6B6B] text-white"
                        : "text-[#4B413C] hover:text-[#26211F]"
                    }`}
                  >
                    Login
                  </button>
                </div>

                {authMode === "login" ? (
                  <form onSubmit={handleCustomerLogin} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Email বা Phone Number
                      </label>
                      <input
                        required
                        type="text"
                        placeholder="email@example.com অথবা 01XXXXXXXXX"
                        value={authIdentifier}
                        onChange={(e) => setAuthIdentifier(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Password
                      </label>
                      <input
                        required
                        type="password"
                        placeholder="••••••••"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>
                    {authError && (
                      <p className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                        {authError}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Login to Profile
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleCustomerRegister} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          পূর্ণ নাম *
                        </label>
                        <input
                          required
                          type="text"
                          placeholder="আপনার নাম"
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          Phone Number *
                        </label>
                        <input
                          required
                          type="tel"
                          placeholder="01XXXXXXXXX"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Email *
                      </label>
                      <input
                        required
                        type="email"
                        placeholder="name@example.com"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        ডেলিভারি ঠিকানা (ঐচ্ছিক)
                      </label>
                      <input
                        type="text"
                        placeholder="বাসা/রোড/এলাকা"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Password *
                      </label>
                      <input
                        required
                        type="password"
                        placeholder="পাসওয়ার্ড দিন"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                      />
                    </div>
                    {authError && (
                      <p className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                        {authError}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Create Profile &amp; Continue
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Product Reviews Modal */}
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
              <div>
                <h3 className="font-serif text-lg text-[#26211F]">
                  {reviewModalProduct.name}
                </h3>
                <p className="text-xs text-[#8C7D74]">
                  Customer Ratings &amp; Reviews
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalProduct(null)}
                className="w-8 h-8 rounded-full bg-[#F5EFEA] text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  রেটিং সিলেক্ট করুন (1 to 5 Stars)
                </label>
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
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  আপনার কমেন্ট
                </label>
                <textarea
                  rows={2}
                  placeholder="প্রোডাক্টটির কোয়ালিটি বা ফিটিং সম্পর্কে লিখুন..."
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                />
              </div>

              {reviewMessage && (
                <p className="text-xs text-[#9E6B6B] font-medium">
                  {reviewMessage}
                </p>
              )}

              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold cursor-pointer"
              >
                Submit Rating &amp; Comment
              </button>
            </form>

            <div className="mt-5 border-t border-[#EFE6DF] pt-4 space-y-3">
              {getProductRatingStats(reviewModalProduct.id).list.length === 0 ? (
                <p className="text-xs text-[#8C7D74]">
                  এখনো কোনো রিভিউ দেওয়া হয়নি। আপনি প্রথম রিভিউ দিন!
                </p>
              ) : (
                getProductRatingStats(reviewModalProduct.id).list.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-xl bg-[#FAF6F3] border border-[#EFE6DF] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-[#26211F]">
                        {rev.customer_name}
                      </strong>
                      <span className="text-[#D49B35] font-semibold">
                        {"★".repeat(rev.rating)} ({rev.rating}/5)
                      </span>
                    </div>
                    <div className="text-[11px] text-[#7E7068]">
                      {rev.customer_email} · {rev.customer_phone}
                    </div>
                    {rev.comment && (
                      <p className="text-[#3E3530] pt-1">{rev.comment}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bag & Checkout Drawer */}
      {checkoutOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-50 bg-black/45 flex justify-end"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="drawer-panel bg-white w-full max-w-md h-full overflow-y-auto p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid #e8eeee",
                  paddingBottom: 14,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 20 }}>
                  Shopping Bag &amp; Checkout
                </h2>
                <button
                  onClick={() => setCheckoutOpen(false)}
                  style={{
                    border: 0,
                    background: "#eef2f0",
                    borderRadius: "50%",
                    width: 32,
                    height: 32,
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>

              {orderSuccess ? (
                <div
                  style={{
                    background: "#eef8f2",
                    border: "1px solid #b6e2c8",
                    padding: 20,
                    borderRadius: 16,
                    marginTop: 20,
                  }}
                >
                  <h3 style={{ margin: "0 0 8px", color: "#155724" }}>
                    ✅ অর্ডার সফলভাবে জমা হয়েছে!
                  </h3>
                  <p style={{ fontSize: 13, margin: "6px 0" }}>
                    <strong>Order Number:</strong> {orderSuccess.orderNumber}
                  </p>
                  <p style={{ fontSize: 13, margin: "6px 0" }}>
                    <strong>মোট বিল:</strong> ৳{orderSuccess.total} |{" "}
                    <strong>অগ্রিম জমা:</strong> ৳{orderSuccess.advance}
                  </p>
                  <p style={{ fontSize: 12, color: "#4d6358", lineHeight: 1.6 }}>
                    আমাদের Admin আপনার Transaction ID যাচাই করে শীঘ্রই অর্ডার
                    Confirm করবেন।
                  </p>
                  <button
                    className="button mt-3 px-5 py-2.5 rounded-full bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer"
                    onClick={() => {
                      setOrderSuccess(null);
                      setCheckoutOpen(false);
                    }}
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <p
                  style={{
                    color: "#718087",
                    marginTop: 30,
                    textAlign: "center",
                  }}
                >
                  আপনার ব্যাগ বর্তমানে খালি। শপ থেকে পছন্দের প্রোডাক্ট যোগ করুন।
                </p>
              ) : (
                <form onSubmit={handleOrderSubmit} style={{ marginTop: 16 }}>
                  <div
                    style={{
                      maxHeight: 180,
                      overflowY: "auto",
                      marginBottom: 14,
                    }}
                  >
                    {cart.map((item, idx) => (
                      <div
                        key={`${item.productId}-${item.size}-${item.color}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "8px 0",
                          borderBottom: "1px solid #f0f4f3",
                          fontSize: 13,
                        }}
                      >
                        <div>
                          <strong>{item.name}</strong>
                          <div style={{ fontSize: 11, color: "#718087" }}>
                            Size: {item.size} · Color: {item.color} · ৳
                            {item.price}
                          </div>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => updateQty(idx, -1)}
                            style={{
                              border: "1px solid #ddd",
                              background: "#fff",
                              borderRadius: 6,
                              width: 24,
                              height: 24,
                              cursor: "pointer",
                            }}
                          >
                            -
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(idx, 1)}
                            style={{
                              border: "1px solid #ddd",
                              background: "#fff",
                              borderRadius: 6,
                              width: 24,
                              height: 24,
                              cursor: "pointer",
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      কাস্টমারের নাম *
                    </label>
                    <input
                      required
                      placeholder="আপনার পূর্ণ নাম লিখুন"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                    />
                  </div>
                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      মোবাইল নম্বর *
                    </label>
                    <input
                      required
                      placeholder="01XXXXXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                    />
                  </div>
                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      ডেলিভারি এলাকা *
                    </label>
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
                  </div>
                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      পূর্ণ ডেলিভারি ঠিকানা *
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder="বাসা নং, রোড, এলাকা, জেলা"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                    />
                  </div>

                  <div
                    className="advance-box"
                    style={{
                      background: "#FFF9EE",
                      border: "1px solid #F2DCAA",
                      padding: 14,
                      borderRadius: 12,
                      fontSize: 12,
                      marginBottom: 14,
                    }}
                  >
                    <strong
                      style={{
                        color: "#8a5300",
                        display: "block",
                        marginBottom: 4,
                      }}
                    >
                      ⚠️ Advance Payment বাধ্যতামূলক (No Cash on Delivery)
                    </strong>
                    <span>{settings.advancePaymentNote}</span>
                    <div
                      style={{
                        marginTop: 8,
                        fontWeight: 700,
                        color: "#203746",
                      }}
                    >
                      নির্ধারিত অগ্রিম পেমেন্ট: ৳{requiredAdvance} (বাকি ৳
                      {grandTotal - requiredAdvance} ডেলিভারির সময়)
                    </div>

                    <div className="payment-tabs flex gap-2 my-2.5">
                      {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                        <button
                          type="button"
                          key={m}
                          className={`payment-tab px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            paymentMethod === m
                              ? "active bg-[#9E6B6B] text-white border-[#9E6B6B]"
                              : "bg-white text-[#26211F] border-[#E5D8CE]"
                          }`}
                          onClick={() => setPaymentMethod(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <div
                      style={{
                        background: "#fff",
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: "1px dashed #d5b482",
                        marginBottom: 10,
                      }}
                    >
                      <strong>{paymentMethod} Personal/Merchant Number:</strong>{" "}
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          color: "#d82a6b",
                        }}
                      >
                        {getMerchantNumber()}
                      </span>
                    </div>

                    <div className="form-field mb-2.5">
                      <label className="block text-xs font-medium mb-1">
                        যে নম্বর থেকে {paymentMethod} করেছেন *
                      </label>
                      <input
                        required
                        placeholder="01XXXXXXXXX"
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                      />
                    </div>
                    <div className="form-field" style={{ marginBottom: 0 }}>
                      <label className="block text-xs font-medium mb-1">
                        {paymentMethod} Transaction ID (TrxID) *
                      </label>
                      <input
                        required
                        placeholder="যেমন: 9H7K2L5M8P"
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: 13,
                      borderTop: "1px solid #e8eeee",
                      paddingTop: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <span>Subtotal:</span>
                      <span>৳{subtotal}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <span>Delivery Fee:</span>
                      <span>৳{deliveryFee}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontWeight: 700,
                        fontSize: 15,
                      }}
                    >
                      <span>Grand Total:</span>
                      <span>৳{grandTotal}</span>
                    </div>
                  </div>

                  {orderError && (
                    <p
                      style={{
                        color: "#c0392b",
                        fontSize: 12,
                        marginTop: 8,
                      }}
                    >
                      {orderError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="button w-full py-3 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold cursor-pointer"
                    style={{ textAlign: "center", marginTop: 12 }}
                  >
                    {submitting
                      ? "অর্ডার প্রসেস হচ্ছে..."
                      : `অগ্রিম ৳${requiredAdvance} পরিশোধ সাপেক্ষে অর্ডার সম্পন্ন করুন`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
```[cite: 8]

---

### ২. কারেক্টেড `app/admin/page.tsx`

```tsx
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_PRODUCTS,
  DEFAULT_SETTINGS,
  OrderRecord,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";
import { getSupabaseClient } from "@/lib/supabase";

type AdminTab =
  | "products"
  | "orders"
  | "customers"
  | "reviews"
  | "payments"
  | "editor"
  | "backup";

interface CustomerProfileItem {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  avatar_url?: string;
  created_at?: string;
}

interface ProductReviewItem {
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

function formatZeroPaddedAccountId(index: number): string {
  const safeIndex = Math.max(0, Number(index) || 0);
  return String(safeIndex).padStart(5, "0");
}

function withCacheBust(url: string, versionKey?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const v = versionKey ?? Date.now();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(v))}`;
}

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState("");
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("products");
  const [statusMsg, setStatusMsg] = useState("");
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);
  const [mediaVersion, setMediaVersion] = useState<number>(Date.now());

  const [products, setProducts] = useState<ProductItem[]>(DEFAULT_PRODUCTS);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pendingDeleteOrderId, setPendingDeleteOrderId] = useState<string | null>(
    null
  );
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [customers, setCustomers] = useState<CustomerProfileItem[]>([]);
  const [reviews, setReviews] = useState<ProductReviewItem[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [reviewFilterRating, setReviewFilterRating] = useState<string>("All");

  // Product Form State (Add / Edit)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState("");
  const [pSku, setPSku] = useState("");
  const [pCategory, setPCategory] = useState("Shirts");
  const [pGender, setPGender] = useState("Men");
  const [pPrice, setPPrice] = useState("");
  const [pComparePrice, setPComparePrice] = useState("");
  const [pStock, setPStock] = useState("10");
  const [pSizes, setPSizes] = useState("M, L, XL");
  const [pColors, setPColors] = useState("Black, White");
  const [pDescription, setPDescription] = useState("");
  const [pImages, setPImages] = useState<string[]>([]);
  const [pActive, setPActive] = useState(true);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Banner Media State (Image + Video support for Hero & Discount Banner)
  const [heroMediaType, setHeroMediaType] = useState<"image" | "video">("image");
  const [heroMediaUrl, setHeroMediaUrl] = useState(
    DEFAULT_SETTINGS.heroBannerUrl
  );
  const [showHeroBanner, setShowHeroBanner] = useState(true);

  const [showDiscountBanner, setShowDiscountBanner] = useState(true);
  const [discountMediaType, setDiscountMediaType] = useState<"image" | "video">(
    "image"
  );
  const [discountMediaUrl, setDiscountMediaUrl] = useState(
    "https://images.unsplash.com/photo-1445205170230-053b83016050?w=1200"
  );
  const [discountSubtitle, setDiscountSubtitle] = useState("SPECIAL OFFER");
  const [discountTitle, setDiscountTitle] = useState("Up to 50% Off");
  const [discountDescription, setDiscountDescription] = useState(
    "Refresh your wardrobe with our exclusive seasonal sale across curated essentials."
  );

  const [runningBackup, setRunningBackup] = useState(false);

  useEffect(() => {
    const linkId = "ibro-admin-fonts";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Hind+Siliguri:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    const savedSession = sessionStorage.getItem("ibro_admin_auth");
    if (savedSession === "true") {
      setIsAuthenticated(true);
    }

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("drive_connected") === "1") {
        setActiveTab("backup");
        setStatusMsg("✅ Google Drive সফলভাবে কানেক্ট হয়েছে!");
      }
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadAdminData();
  }, [isAuthenticated]);

  const syncBannerStateFromSettings = (s: StoreSettings) => {
    const anyS = s as StoreSettings & {
      heroMediaType?: "image" | "video";
      showHeroBanner?: boolean;
      showDiscountBanner?: boolean;
      discountMediaType?: "image" | "video";
      discountBannerUrl?: string;
      discountBannerSubtitle?: string;
      discountBannerTitle?: string;
      discountBannerDescription?: string;
    };

    const detectedHeroVideo =
      anyS.heroMediaType === "video" ||
      /\.(mp4|webm|ogg)(\?|$)/i.test(s.heroBannerUrl || "");

    setHeroMediaType(detectedHeroVideo ? "video" : "image");
    setHeroMediaUrl(s.heroBannerUrl || DEFAULT_SETTINGS.heroBannerUrl);
    setShowHeroBanner(anyS.showHeroBanner !== false);

    if (typeof anyS.showDiscountBanner === "boolean") {
      setShowDiscountBanner(anyS.showDiscountBanner);
    }
    if (anyS.discountBannerUrl) {
      setDiscountMediaUrl(anyS.discountBannerUrl);
      const isDiscVid =
        anyS.discountMediaType === "video" ||
        /\.(mp4|webm|ogg)(\?|$)/i.test(anyS.discountBannerUrl);
      setDiscountMediaType(isDiscVid ? "video" : "image");
    }
    if (anyS.discountBannerSubtitle) {
      setDiscountSubtitle(anyS.discountBannerSubtitle);
    }
    if (anyS.discountBannerTitle) setDiscountTitle(anyS.discountBannerTitle);
    if (anyS.discountBannerDescription) {
      setDiscountDescription(anyS.discountBannerDescription);
    }
  };

  const loadAdminData = async () => {
    const stamp = Date.now();
    setMediaVersion(stamp);

    try {
      const [pRes, oRes, sRes] = await Promise.all([
        fetch(`/api/products?all=1&t=${stamp}`, {
          cache: "no-store",
        }).catch(() => null),
        fetch(`/api/orders?t=${stamp}`, { cache: "no-store" }).catch(
          () => null
        ),
        fetch(`/api/settings?t=${stamp}`, { cache: "no-store" }).catch(
          () => null
        ),
      ]);

      let gotProducts = false;
      if (pRes && pRes.ok) {
        const d = await pRes.json();
        setDbConnected(Boolean(d.configured));
        if (d.configured && Array.isArray(d.products)) {
          gotProducts = true;
          setProducts(d.products);
          localStorage.setItem(
            "ibro_store_products",
            JSON.stringify(d.products)
          );
        }
      }
      if (!gotProducts) {
        const localP = localStorage.getItem("ibro_store_products");
        if (localP) setProducts(JSON.parse(localP));
      }

      let gotOrders = false;
      if (oRes && oRes.ok) {
        const d = await oRes.json();
        if (Array.isArray(d.orders)) {
          gotOrders = true;
          setOrders(d.orders);
          localStorage.setItem("ibro_store_orders", JSON.stringify(d.orders));
        }
      }
      if (!gotOrders) {
        const localO = localStorage.getItem("ibro_store_orders");
        if (localO) setOrders(JSON.parse(localO));
      }

      let gotSettings = false;
      if (sRes && sRes.ok) {
        const d = await sRes.json();
        if (d.settings) {
          gotSettings = true;
          const merged = { ...DEFAULT_SETTINGS, ...d.settings };
          setSettings(merged);
          syncBannerStateFromSettings(merged);
          localStorage.setItem("ibro_store_settings", JSON.stringify(merged));
        }
      }
      if (!gotSettings) {
        const localS = localStorage.getItem("ibro_store_settings");
        if (localS) {
          const mergedLocal = { ...DEFAULT_SETTINGS, ...JSON.parse(localS) };
          setSettings(mergedLocal);
          syncBannerStateFromSettings(mergedLocal);
        }
      }

      const supabase = getSupabaseClient();
      if (supabase) {
        const { data: custRows, error: custErr } = await supabase
          .from("customer_profiles")
          .select("id, full_name, email, phone, avatar_url, created_at")
          .order("created_at", { ascending: false });

        if (!custErr && Array.isArray(custRows)) {
          setCustomers(custRows as CustomerProfileItem[]);
          localStorage.setItem("ibro_customers", JSON.stringify(custRows));
        } else {
          const localCustomers = localStorage.getItem("ibro_customers");
          if (localCustomers) setCustomers(JSON.parse(localCustomers));
        }

        const { data: revRows, error: revErr } = await supabase
          .from("product_reviews")
          .select(
            "id, product_id, customer_id, rating, comment, created_at, customer_profiles(full_name, email, phone)"
          )
          .order("created_at", { ascending: false });

        if (!revErr && Array.isArray(revRows)) {
          const mappedRev: ProductReviewItem[] = revRows.map((r: any) => ({
            id: r.id,
            product_id: r.product_id,
            customer_id: r.customer_id,
            customer_name: r.customer_profiles?.full_name || "Customer",
            customer_email: r.customer_profiles?.email || "",
            customer_phone: r.customer_profiles?.phone || "",
            rating: Number(r.rating || 5),
            comment: r.comment || "",
            created_at: r.created_at,
          }));
          setReviews(mappedRev);
          localStorage.setItem(
            "ibro_product_reviews",
            JSON.stringify(mappedRev)
          );
        } else {
          const localReviews = localStorage.getItem("ibro_product_reviews");
          if (localReviews) setReviews(JSON.parse(localReviews));
        }
      } else {
        const localCustomers = localStorage.getItem("ibro_customers");
        if (localCustomers) setCustomers(JSON.parse(localCustomers));
        const localReviews = localStorage.getItem("ibro_product_reviews");
        if (localReviews) setReviews(JSON.parse(localReviews));
      }
    } catch {
      // Preserve current state
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: adminEmailInput.trim(),
          password: adminPasswordInput,
        });
        if (!error && data.user) {
          const role = data.user.user_metadata?.role;
          if (role !== "admin") {
            await supabase.auth.signOut();
            throw new Error(
              "অ্যাক্সেস অস্বীকৃত: আপনার অ্যাকাউন্টে Admin অনুমতি নেই।"
            );
          }
          sessionStorage.setItem("ibro_admin_auth", "true");
          setIsAuthenticated(true);
          return;
        }
      }

      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_admin",
          email: adminEmailInput.trim(),
          password: adminPasswordInput,
        }),
      });
      const data = await res.json();
      if (res.ok && data.authenticated) {
        sessionStorage.setItem("ibro_admin_auth", "true");
        setIsAuthenticated(true);
      } else {
        setAuthError(
          data.error ||
            "ইমেইল বা পাসওয়ার্ড সঠিক নয়। শুধু অনুমোদিত Admin প্রবেশ করতে পারবেন।"
        );
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    const supabase = getSupabaseClient();
    if (supabase) await supabase.auth.signOut();
    sessionStorage.removeItem("ibro_admin_auth");
    setIsAuthenticated(false);
  };

  const handleMediaFileUpload = async (
    files: FileList | null,
    target: "product" | "logo" | "hero_banner" | "discount_banner"
  ) => {
    if (!files || files.length === 0) return;
    setUploadingImg(true);
    const uploadStamp = Date.now();
    try {
      const uploadedUrls: string[] = [];
      let detectedVideo = false;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type.startsWith("video/")) {
          detectedVideo = true;
        }

        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (res.ok && data.url) {
          uploadedUrls.push(withCacheBust(data.url, `${uploadStamp}-${i}`));
        } else {
          const reader = await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.readAsDataURL(file);
          });
          uploadedUrls.push(reader);
        }
      }

      setMediaVersion(uploadStamp);

      if (target === "product") {
        setPImages((prev) => [...prev, ...uploadedUrls]);
      } else if (target === "logo" && uploadedUrls[0]) {
        setSettings((prev) => ({ ...prev, logoUrl: uploadedUrls[0] }));
      } else if (target === "hero_banner" && uploadedUrls[0]) {
        const nextType = detectedVideo ? "video" : "image";
        setHeroMediaType(nextType);
        setHeroMediaUrl(uploadedUrls[0]);
        setSettings((prev) => ({ ...prev, heroBannerUrl: uploadedUrls[0] }));
      } else if (target === "discount_banner" && uploadedUrls[0]) {
        const nextType = detectedVideo ? "video" : "image";
        setDiscountMediaType(nextType);
        setDiscountMediaUrl(uploadedUrls[0]);
      }
      setStatusMsg(
        detectedVideo
          ? "✅ ভিডিও সফলভাবে আপলোড হয়েছে!"
          : "✅ ছবি সফলভাবে আপলোড হয়েছে!"
      );
    } catch {
      setStatusMsg("⚠️ মিডিয়া আপলোডে সমস্যা হয়েছে।");
    } finally {
      setUploadingImg(false);
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setPName("");
    setPSku("");
    setPCategory("Shirts");
    setPGender("Men");
    setPPrice("");
    setPComparePrice("");
    setPStock("10");
    setPSizes("M, L, XL");
    setPColors("Black, White");
    setPDescription("");
    setPImages([]);
    setPActive(true);
  };

  const handleEditProductClick = (p: ProductItem) => {
    setEditingProductId(p.id);
    setPName(p.name);
    setPSku(p.sku);
    setPCategory(p.category);
    setPGender(p.gender);
    setPPrice(String(p.price));
    setPComparePrice(p.compare_at_price ? String(p.compare_at_price) : "");
    setPStock(String(p.stock));
    setPSizes((p.sizes || []).join(", "));
    setPColors((p.colors || []).join(", "));
    setPDescription(p.description || "");
    setPImages(p.image_urls || []);
    setPActive(p.active);
    setActiveTab("products");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const productObj: ProductItem = {
      id: editingProductId || `prod-${Date.now()}`,
      sku: pSku.trim() || `IBRO-${Math.floor(1000 + Math.random() * 9000)}`,
      name: pName.trim(),
      slug:
        pName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-") +
        "-" +
        Date.now().toString().slice(-4),
      description: pDescription.trim(),
      category: pCategory.trim(),
      gender: pGender,
      price: Number(pPrice),
      compare_at_price: pComparePrice ? Number(pComparePrice) : undefined,
      image_urls:
        pImages.length > 0
          ? pImages
          : [
              "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=700",
            ],
      sizes: pSizes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      colors: pColors
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
      stock: Number(pStock),
      active: pActive,
    };

    const res = await fetch("/api/products", {
      method: editingProductId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(productObj),
    }).catch(() => null);

    if (res && !res.ok) {
      const errData = await res.json().catch(() => ({}));
      const updatedList = editingProductId
        ? products.map((item) =>
            item.id === editingProductId ? productObj : item
          )
        : [productObj, ...products];
      setProducts(updatedList);
      localStorage.setItem("ibro_store_products", JSON.stringify(updatedList));
      setStatusMsg(
        `⚠️ লোকাল ব্রাউজারে সেভ হয়েছে, কিন্তু ডাটাবেজে সেভ হয়নি: ${
          errData.error || "Supabase Env চেক করুন"
        }`
      );
    } else {
      await loadAdminData();
      setStatusMsg(
        editingProductId
          ? "✅ প্রোডাক্ট সব ডিভাইসের জন্য আপডেট করা হয়েছে!"
          : "✅ নতুন প্রোডাক্ট সব ডিভাইসের জন্য যোগ করা হয়েছে!"
      );
    }
    resetProductForm();
  };

  const handleToggleProductVisibility = async (p: ProductItem) => {
    const updated = { ...p, active: !p.active };
    const updatedList = products.map((item) =>
      item.id === p.id ? updated : item
    );
    setProducts(updatedList);
    localStorage.setItem("ibro_store_products", JSON.stringify(updatedList));

    await fetch("/api/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    }).catch(() => null);

    await loadAdminData();
    setStatusMsg(
      updated.active
        ? "👁️ প্রোডাক্টটি স্টোরে দৃশ্যমান করা হয়েছে।"
        : "🙈 প্রোডাক্টটি স্টোর থেকে Hide করা হয়েছে।"
    );
  };

  const handleDeleteProduct = async (p: ProductItem) => {
    if (!confirm("আপনি কি নিশ্চিতভাবে এই প্রোডাক্টটি ডিলিট করতে চান?")) return;

    const res = await fetch(
      `/api/products?id=${encodeURIComponent(p.id)}&sku=${encodeURIComponent(
        p.sku
      )}`,
      { method: "DELETE", cache: "no-store" }
    ).catch(() => null);

    const updatedList = products.filter((item) => item.id !== p.id);
    setProducts(updatedList);
    localStorage.setItem("ibro_store_products", JSON.stringify(updatedList));

    if (res && !res.ok) {
      setStatusMsg(
        "⚠️ শুধুমাত্র এই ব্রাউজার থেকে ডিলিট হয়েছে। সব ব্রাউজারে সিঙ্ক করতে Vercel-এ Supabase Keys যোগ করুন।"
      );
    } else {
      await loadAdminData();
      setStatusMsg(
        "🗑️ প্রোডাক্টটি ডাটাবেজ থেকে স্থায়ীভাবে ডিলিট করা হয়েছে (সব ডিভাইসে আপডেট হয়েছে)।"
      );
    }
  };

  const handleUpdateOrder = async (
    orderId: string,
    patch: Partial<Pick<OrderRecord, "order_status" | "payment_status">>
  ) => {
    const updatedOrders = orders.map((o) =>
      o.id === orderId ? { ...o, ...patch } : o
    );
    setOrders(updatedOrders);
    localStorage.setItem("ibro_store_orders", JSON.stringify(updatedOrders));

    await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: orderId, ...patch }),
    }).catch(() => null);

    await loadAdminData();
    setStatusMsg("✅ অর্ডার ও পেমেন্ট স্ট্যাটাস আপডেট হয়েছে!");
  };

  const handleConfirmDeleteOrder = async (order: OrderRecord) => {
    const key = order.id || order.order_number;
    setDeletingOrderId(key);
    setStatusMsg("");

    try {
      const params = new URLSearchParams();
      if (order.id) params.set("id", String(order.id));
      if (order.order_number) {
        params.set("order_number", String(order.order_number));
      }

      const res = await fetch(`/api/orders?${params.toString()}`, {
        method: "DELETE",
        cache: "no-store",
      }).catch(() => null);

      const updatedOrders = orders.filter(
        (item) =>
          !(
            (order.id && item.id === order.id) ||
            (order.order_number && item.order_number === order.order_number)
          )
      );
      setOrders(updatedOrders);
      localStorage.setItem("ibro_store_orders", JSON.stringify(updatedOrders));
      setPendingDeleteOrderId(null);

      if (res && !res.ok) {
        const errData = await res.json().catch(() => ({}));
        setStatusMsg(
          `⚠️ লোকাল লিস্ট থেকে ডিলিট হয়েছে, তবে সার্ভার রেসপন্স: ${
            errData.error || "Check API"
          }`
        );
      } else {
        await loadAdminData();
        setStatusMsg(
          `🗑️ অর্ডার (${order.order_number}) কনফার্মেশনের পর স্থায়ীভাবে ডিলিট করা হয়েছে।`
        );
      }
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm("আপনি কি এই রিভিউটি মুছে ফেলতে চান?")) return;

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("product_reviews").delete().eq("id", reviewId);
    }

    const nextReviews = reviews.filter((r) => r.id !== reviewId);
    setReviews(nextReviews);
    localStorage.setItem("ibro_product_reviews", JSON.stringify(nextReviews));
    setStatusMsg("🗑️ রিভিউটি মুছে ফেলা হয়েছে।");
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();

    const fullPayload = {
      ...settings,
      heroBannerUrl: heroMediaUrl,
      heroMediaType,
      showHeroBanner,
      showDiscountBanner,
      discountMediaType,
      discountBannerUrl: discountMediaUrl,
      discountBannerSubtitle: discountSubtitle,
      discountBannerTitle: discountTitle,
      discountBannerDescription: discountDescription,
    };

    setSettings(fullPayload);
    localStorage.setItem("ibro_store_settings", JSON.stringify(fullPayload));

    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_settings", settings: fullPayload }),
    }).catch(() => null);

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("site_banners").upsert([
        {
          id: "hero_banner",
          media_type: heroMediaType,
          media_url: heroMediaUrl,
          subtitle: settings.heroBadge,
          title: `${settings.heroTitleLine1} ${settings.heroTitleItalic}`.trim(),
          description: settings.heroDescription,
          button_text: "Shop Now",
          button_link: "#shop",
          is_active: showHeroBanner,
        },
        {
          id: "discount_banner",
          media_type: discountMediaType,
          media_url: discountMediaUrl,
          subtitle: discountSubtitle,
          title: discountTitle,
          description: discountDescription,
          button_text: "Shop Sale",
          button_link: "#shop",
          is_active: showDiscountBanner,
        },
      ]);
    }

    await loadAdminData();
    setStatusMsg(
      "✅ ওয়েবসাইট ডিজাইন, লোগো, ছবি/ভিডিও ব্যানার, ফন্ট ও পেমেন্ট সেটিংস সেভ হয়েছে!"
    );
  };

  const handleTriggerBackup = async () => {
    setRunningBackup(true);
    setStatusMsg("");
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          products,
          orders,
          settings,
          customers,
          reviews,
        }),
      });
      const data = await res.json();
      if (data.uploadedToDrive) {
        const now = new Date().toISOString();
        const nextSettings = { ...settings, lastBackupAt: now };
        setSettings(nextSettings);
        localStorage.setItem(
          "ibro_store_settings",
          JSON.stringify(nextSettings)
        );
        setStatusMsg(
          `✅ Google Drive-এ ফুল ব্যাকআপ সম্পন্ন হয়েছে! File: ${data.fileName}`
        );
      } else {
        const blob = new Blob([JSON.stringify(data.backupPayload, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download =
          data.fileName ||
          `IBRO_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMsg(
          "📦 লোকাল ব্যাকআপ ফাইল ডাউনলোড হয়েছে (Google Drive OAuth কানেক্ট করলে সরাসরি ড্রাইভে যাবে)।"
        );
      }
    } catch {
      setStatusMsg("⚠️ ব্যাকআপ নিতে সমস্যা হয়েছে।");
    } finally {
      setRunningBackup(false);
    }
  };

  const getProductNameById = (prodId: string) => {
    const found = products.find((p) => p.id === prodId);
    return found ? `${found.name} (${found.sku})` : prodId;
  };

  const indexedCustomers = customers.map((cust, idx) => ({
    ...cust,
    accountId: formatZeroPaddedAccountId(idx),
  }));

  const filteredCustomers = indexedCustomers.filter((c) => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.full_name?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.phone?.toLowerCase().includes(q) ||
      c.accountId?.toLowerCase().includes(q) ||
      c.id?.toLowerCase().includes(q)
    );
  });

  const filteredReviews = reviews.filter((r) => {
    if (reviewFilterRating === "All") return true;
    return String(r.rating) === reviewFilterRating;
  });

  const adminFontStyle: React.CSSProperties = {
    fontFamily: "'Hind Siliguri', 'DM Sans', sans-serif",
  };

  const adminHeadingStyle: React.CSSProperties = {
    fontFamily: "'Playfair Display', 'Hind Siliguri', serif",
  };

  if (!isAuthenticated) {
    return (
      <main
        style={adminFontStyle}
        className="min-h-screen flex items-center justify-center bg-[#F4F7F5] p-5 leading-relaxed"
      >
        <div className="w-full max-w-md bg-white p-8 rounded-3xl shadow-sm border border-[#E5ECE8]">
          <Link
            href="/"
            className="text-xs font-medium text-[#6C7F87] hover:text-[#203746]"
          >
            ← Back to Store
          </Link>
          <p className="mt-6 text-[11px] uppercase tracking-[0.22em] text-[#7A8E96] font-semibold">
            RESTRICTED AREA
          </p>
          <h1
            style={adminHeadingStyle}
            className="mt-1 text-3xl text-[#203746]"
          >
            Admin Login
          </h1>
          <p className="mt-2 text-xs text-[#5E727B] leading-relaxed">
            শুধুমাত্র অনুমোদিত Admin ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।
          </p>

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#203746] mb-1.5">
                Admin Email
              </label>
              <input
                type="email"
                required
                placeholder="admin@ibrofashion.com"
                value={adminEmailInput}
                onChange={(e) => setAdminEmailInput(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#D8E2DE] text-sm focus:outline-none focus:border-[#203746]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#203746] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#D8E2DE] text-sm focus:outline-none focus:border-[#203746]"
              />
            </div>

            {authError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-full bg-[#203746] hover:bg-[#172833] text-white text-xs font-semibold tracking-wide transition cursor-pointer"
            >
              {authLoading ? "যাচাই করা হচ্ছে..." : "Login to Admin Dashboard"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main
      style={adminFontStyle}
      className="min-h-screen bg-[#F6F8F7] text-[#203746] leading-relaxed"
    >
      <div className="max-w-6xl mx-auto px-4 md:px-6 pt-7 pb-24">
        <div className="bg-white rounded-3xl border border-[#E6ECE9] p-5 md:p-6 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
          <div>
            <Link
              href="/"
              className="text-xs font-medium text-[#6A7E87] hover:text-[#203746]"
            >
              ← View Live Website
            </Link>
            <h1
              style={adminHeadingStyle}
              className="mt-1 text-2xl md:text-4xl text-[#203746]"
            >
              {settings.siteName} Admin Dashboard
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3.5 py-1.5 rounded-full">
              ● Authorized Admin
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-1.5 rounded-full bg-[#EEF2F0] hover:bg-[#E1E8E4] text-xs font-semibold text-[#203746] transition cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mt-5">
          <div className="bg-white rounded-2xl border border-[#E6ECE9] p-4">
            <span className="text-[11px] uppercase tracking-wider text-[#72858D] font-semibold">
              Total Products
            </span>
            <div className="mt-1 text-2xl font-bold text-[#203746]">
              {products.length}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6ECE9] p-4">
            <span className="text-[11px] uppercase tracking-wider text-[#72858D] font-semibold">
              Total Orders
            </span>
            <div className="mt-1 text-2xl font-bold text-[#203746]">
              {orders.length}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6ECE9] p-4">
            <span className="text-[11px] uppercase tracking-wider text-[#72858D] font-semibold">
              Customer Profiles
            </span>
            <div className="mt-1 text-2xl font-bold text-[#203746]">
              {customers.length}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6ECE9] p-4">
            <span className="text-[11px] uppercase tracking-wider text-[#72858D] font-semibold">
              Ratings &amp; Reviews
            </span>
            <div className="mt-1 text-2xl font-bold text-[#203746]">
              {reviews.length}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-5 mb-5">
          {[
            { id: "products", label: `📦 Products (${products.length})` },
            { id: "orders", label: `🛍️ Orders (${orders.length})` },
            {
              id: "customers",
              label: `👥 Customer Profiles (${customers.length})`,
            },
            { id: "reviews", label: `⭐ Ratings & Reviews (${reviews.length})` },
            { id: "payments", label: "💳 Advance & Mobile Banking" },
            { id: "editor", label: "🎨 Website & Media Editor" },
            { id: "backup", label: "☁️ Google Drive Backup" },
          ].map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as AdminTab);
                setStatusMsg("");
              }}
              className={`px-4 py-2.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#203746] text-white shadow-xs"
                  : "bg-white text-[#203746] border border-[#E2E9E5] hover:bg-[#EEF3F0]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {dbConnected === false && (
          <div className="mb-4 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
            ⚠️ <strong>Database Sync Warning:</strong> Supabase Environment
            Variables (<code>NEXT_PUBLIC_SUPABASE_URL</code> এবং{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code>) এখনো কানেক্ট করা হয়নি।
            পরিবর্তনগুলো আপাতত এই ব্রাউজারে সেভ হচ্ছে।
          </div>
        )}

        {statusMsg && (
          <div className="mb-5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-900">
            {statusMsg}
          </div>
        )}

        {activeTab === "products" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveProduct}
              className="lg:col-span-5 bg-white p-6 rounded-3xl border border-[#E6ECE9] space-y-3.5"
            >
              <h2 style={adminHeadingStyle} className="text-xl text-[#203746]">
                {editingProductId
                  ? "✏️ প্রোডাক্ট এডিট করুন"
                  : "➕ নতুন প্রোডাক্ট যোগ করুন"}
              </h2>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  প্রোডাক্টের নাম *
                </label>
                <input
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="যেমন: Premium Cotton Panjabi"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Product ID / SKU *
                  </label>
                  <input
                    required
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    placeholder="IBRO-PJ-101"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Stock পরিমাণ *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Category
                  </label>
                  <input
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value)}
                    placeholder="Shirts / T-Shirts / Panjabi"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Section (Men / Women)
                  </label>
                  <select
                    value={pGender}
                    onChange={(e) => setPGender(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm bg-white"
                  >
                    <option value="Men">Men</option>
                    <option value="Women">Women</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    বিক্রয় মূল্য (৳) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    placeholder="1490"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    আগের দাম / Compare Price (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pComparePrice}
                    onChange={(e) => setPComparePrice(e.target.value)}
                    placeholder="1850"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Sizes (কমা দিয়ে লিখুন)
                  </label>
                  <input
                    value={pSizes}
                    onChange={(e) => setPSizes(e.target.value)}
                    placeholder="M, L, XL, XXL"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Colors (কমা দিয়ে লিখুন)
                  </label>
                  <input
                    value={pColors}
                    onChange={(e) => setPColors(e.target.value)}
                    placeholder="Black, White, Navy"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  বিবরণ (Description)
                </label>
                <textarea
                  rows={2}
                  value={pDescription}
                  onChange={(e) => setPDescription(e.target.value)}
                  placeholder="কাপড়ের মান ও বিস্তারিত বিবরণ..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  মোবাইল বা কম্পিউটার থেকে একাধিক ছবি আপলোড করুন
                </label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) =>
                    handleMediaFileUpload(e.target.files, "product")
                  }
                  className="text-xs text-[#5E727B]"
                />
                {uploadingImg && (
                  <p className="text-xs text-[#6A7E87] mt-1">
                    মিডিয়া আপলোড হচ্ছে...
                  </p>
                )}
                {pImages.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {pImages.map((img, idx) => (
                      <div key={idx} className="relative">
                        <img
                          src={withCacheBust(img, mediaVersion)}
                          alt="Preview"
                          className="w-16 h-16 object-cover rounded-xl border border-[#E2E9E5]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPImages((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] flex items-center justify-center cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium pt-1">
                <input
                  type="checkbox"
                  checked={pActive}
                  onChange={(e) => setPActive(e.target.checked)}
                />
                স্টোরে প্রোডাক্টটি দৃশ্যমান (Visible) রাখুন
              </label>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#203746] hover:bg-[#162733] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {editingProductId ? "Save Changes" : "Add Product"}
                </button>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="px-4 py-2.5 rounded-full bg-[#EEF2F0] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-[#E6ECE9]">
              <h2
                style={adminHeadingStyle}
                className="text-xl text-[#203746] mb-4"
              >
                সকল প্রোডাক্ট ({products.length})
              </h2>
              <div className="space-y-3">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                      p.active
                        ? "bg-[#FAFDFB] border-[#E6ECE9]"
                        : "bg-gray-50 border-gray-200 opacity-65"
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <img
                        src={withCacheBust(
                          p.image_urls?.[0] ||
                            "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=200",
                          mediaVersion
                        )}
                        alt={p.name}
                        className="w-16 h-16 object-cover rounded-xl border border-[#E2E9E5]"
                      />
                      <div>
                        <div className="text-[11px] text-[#72858D]">
                          SKU: <strong>{p.sku}</strong> · {p.gender} /{" "}
                          {p.category}
                        </div>
                        <h3 className="font-semibold text-sm text-[#203746]">
                          {p.name}
                        </h3>
                        <div className="text-xs mt-0.5">
                          <strong>৳{p.price}</strong> · Stock:{" "}
                          <strong>{p.stock}</strong> ·{" "}
                          <span
                            className={
                              p.active
                                ? "text-emerald-700 font-semibold"
                                : "text-amber-700 font-semibold"
                            }
                          >
                            {p.active ? "Visible" : "Hidden"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditProductClick(p)}
                        className="px-3 py-1.5 rounded-lg bg-[#203746] text-white text-xs font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleProductVisibility(p)}
                        className="px-3 py-1.5 rounded-lg bg-[#EEF2F0] text-[#203746] text-xs font-medium cursor-pointer"
                      >
                        {p.active ? "Hide" : "Show"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "orders" && (
          <div className="bg-white p-6 rounded-3xl border border-[#E6ECE9]">
            <h2
              style={adminHeadingStyle}
              className="text-2xl text-[#203746] mb-4"
            >
              Order Management &amp; Advance Payment Verification
            </h2>
            {orders.length === 0 ? (
              <p className="text-sm text-[#72858D] py-8 text-center">
                এখনো কোনো অর্ডার নেই। নতুন অর্ডার এলে এখানে দেখাবে অথবা প্রয়োজন
                শেষ হলে ডিলিট করার পর তালিকা খালি থাকবে।
              </p>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const orderKey = order.id || order.order_number;
                  const isConfirmingDelete = pendingDeleteOrderId === orderKey;
                  const isDeletingNow = deletingOrderId === orderKey;

                  return (
                    <div
                      key={orderKey}
                      className="border border-[#E2E9E5] rounded-2xl p-4 md:p-5 bg-[#FAFDFB]"
                    >
                      <div className="flex flex-wrap justify-between gap-4 border-b border-[#E8EFEA] pb-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-base text-[#203746]">
                              {order.order_number}
                            </strong>
                            <span className="text-xs text-[#72858D]">
                              {new Date(order.created_at).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-xs mt-1.5">
                            👤 <strong>{order.customer_name}</strong> · 📞{" "}
                            <strong>{order.phone}</strong>
                          </div>
                          <div className="text-xs text-[#556972] mt-1">
                            📍 {order.delivery_address}
                          </div>
                        </div>

                        <div className="flex flex-col items-start sm:items-end gap-2">
                          {isConfirmingDelete ? (
                            <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 px-3 py-2 rounded-xl text-xs">
                              <span className="text-red-800 font-semibold">
                                এই অর্ডারটি ডিলিট করবেন?
                              </span>
                              <button
                                type="button"
                                disabled={isDeletingNow}
                                onClick={() => handleConfirmDeleteOrder(order)}
                                className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
                              >
                                {isDeletingNow
                                  ? "Deleting..."
                                  : "Submit Delete"}
                              </button>
                              <button
                                type="button"
                                disabled={isDeletingNow}
                                onClick={() => setPendingDeleteOrderId(null)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-gray-300 text-gray-700 font-medium cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteOrderId(orderKey)}
                              className="px-3.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition cursor-pointer"
                            >
                              🗑️ Delete
                            </button>
                          )}

                          <div className="bg-white border border-[#E2E9E5] p-3.5 rounded-xl min-w-[260px] text-xs">
                            <div className="font-bold text-[#203746]">
                              💳 {order.payment_method} Advance: ৳
                              {order.advance_amount} / Total: ৳{order.total}
                            </div>
                            <div className="mt-1">
                              Sender: <strong>{order.sender_number}</strong>
                            </div>
                            <div className="mt-0.5 text-pink-700">
                              TrxID: <strong>{order.transaction_id}</strong>
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                              <span>Payment Verify:</span>
                              <select
                                value={order.payment_status}
                                onChange={(e) =>
                                  handleUpdateOrder(order.id, {
                                    payment_status: e.target
                                      .value as OrderRecord["payment_status"],
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-[#D8E2DE] bg-white text-xs"
                              >
                                <option value="pending_verification">
                                  Pending Verification
                                </option>
                                <option value="verified">✅ Verified</option>
                                <option value="rejected">❌ Rejected</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="my-3 text-xs">
                        <strong className="text-[#203746]">Ordered Items:</strong>
                        <ul className="mt-1.5 space-y-1 pl-4 list-disc text-[#465A62]">
                          {(order.items || []).map((it, i) => (
                            <li key={i}>
                              {it.name} ({it.sku}) — Size: {it.size}, Color:{" "}
                              {it.color} × {it.quantity} = ৳
                              {it.price * it.quantity}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2">
                        <span className="text-xs font-semibold mr-1">
                          Order Progress:
                        </span>
                        {(
                          [
                            "Pending",
                            "Confirmed",
                            "Processing",
                            "Shipped",
                            "Delivered",
                            "Cancelled",
                          ] as const
                        ).map((st) => (
                          <button
                            type="button"
                            key={st}
                            onClick={() =>
                              handleUpdateOrder(order.id, { order_status: st })
                            }
                            className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                              order.order_status === st
                                ? st === "Cancelled"
                                  ? "bg-red-600 text-white"
                                  : "bg-[#203746] text-white"
                                : "bg-[#EEF2F0] text-[#203746] hover:bg-[#E1E8E4]"
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "customers" && (
          <div
            style={{
              boxShadow:
                "0 14px 34px -10px rgba(32, 55, 70, 0.12), 0 4px 12px -2px rgba(32, 55, 70, 0.06)",
            }}
            className="bg-white p-6 md:p-7 rounded-3xl border border-[#DCE6E2]"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#EAF0ED]">
              <div>
                <h2
                  style={adminHeadingStyle}
                  className="text-2xl md:text-3xl text-[#203746] font-semibold"
                >
                  Customer Profiles ({filteredCustomers.length})
                </h2>
                <p className="text-xs md:text-sm text-[#5A6F78] mt-1">
                  কাস্টমারদের তৈরি প্রোফাইল, যোগাযোগের তথ্য, অ্যাকাউন্ট আইডি
                  (00000 থেকে শুরু) এবং প্রোফাইল ছবি এখানে সুন্দরভাবে সাজানো
                  আছে।
                </p>
              </div>

              <div
                style={{
                  boxShadow:
                    "0 6px 16px -4px rgba(32, 55, 70, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.9)",
                }}
                className="relative flex items-center bg-[#F9FBFA] border-2 border-[#203746]/25 focus-within:border-[#203746] focus-within:bg-white rounded-2xl px-3.5 py-2.5 w-full md:w-80 transition-all"
              >
                <span className="text-sm mr-2.5 select-none">🔎</span>
                <input
                  type="text"
                  placeholder="নাম, ইমেইল, ফোন বা Account ID খুঁজুন..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full bg-transparent text-xs md:text-sm font-medium text-[#203746] placeholder:text-[#788C94] focus:outline-none"
                />
                {customerSearch && (
                  <button
                    type="button"
                    onClick={() => setCustomerSearch("")}
                    aria-label="Clear search"
                    className="ml-2 w-6 h-6 rounded-full bg-[#E6ECE9] hover:bg-[#D5DFDA] text-[#203746] text-xs font-bold flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="py-12 text-center bg-[#F9FBFA] rounded-2xl border border-dashed border-[#D6E0DC] mt-5">
                <p className="text-sm font-medium text-[#6A7E87]">
                  কোনো কাস্টমার প্রোফাইল পাওয়া যায়নি।
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3.5">
                {filteredCustomers.map((cust) => (
                  <div
                    key={cust.id}
                    style={{
                      boxShadow:
                        "0 8px 20px -6px rgba(32, 55, 70, 0.10), 0 2px 6px -1px rgba(32, 55, 70, 0.05)",
                    }}
                    className="group w-full rounded-2xl border border-[#DCE6E2] hover:border-[#203746]/40 bg-gradient-to-r from-white via-[#FCFDFC] to-[#F4F8F7] px-4 md:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all hover:-translate-y-0.5"
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                      <div className="flex items-center gap-2.5 shrink-0">
                        <img
                          src={
                            cust.avatar_url
                              ? withCacheBust(cust.avatar_url, mediaVersion)
                              : "https://ui-avatars.com/api/?name=" +
                                encodeURIComponent(
                                  cust.full_name || "Customer"
                                ) +
                                "&background=203746&color=ffffff"
                          }
                          alt={cust.full_name}
                          style={{
                            width: "42px",
                            height: "42px",
                            minWidth: "42px",
                            minHeight: "42px",
                            maxWidth: "42px",
                            maxHeight: "42px",
                            objectFit: "cover",
                            borderRadius: "9999px",
                            border: "2px solid #203746",
                            boxShadow: "0 4px 10px rgba(32, 55, 70, 0.18)",
                          }}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base md:text-lg font-bold text-[#182B37] truncate">
                            {cust.full_name || "Unnamed Customer"}
                          </h3>
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Active Profile
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs md:text-sm text-[#3A4F59]">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <span>✉️</span>
                            <span className="break-all">{cust.email || "—"}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#203746]">
                            <span>📞</span>
                            <span>{cust.phone || "—"}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        boxShadow: "inset 0 1px 2px rgba(32, 55, 70, 0.08)",
                      }}
                      className="lg:text-right bg-white border border-[#DCE6E2] rounded-xl px-4 py-2.5 shrink-0"
                    >
                      <span className="block text-[10px] uppercase tracking-wider font-bold text-[#6E828B]">
                        Account ID
                      </span>
                      <span className="block mt-0.5 font-mono text-sm font-bold tracking-widest text-[#203746] select-all">
                        {cust.accountId}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "reviews" && (
          <div className="bg-white p-6 rounded-3xl border border-[#E6ECE9]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2
                  style={adminHeadingStyle}
                  className="text-2xl text-[#203746]"
                >
                  Ratings &amp; Reviews ({filteredReviews.length})
                </h2>
                <p className="text-xs text-[#6A7E87] mt-0.5">
                  কাস্টমারদের দেওয়া প্রোডাক্ট রেটিং এবং কমেন্টসমূহ।
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["All", "5", "4", "3", "2", "1"].map((starOpt) => (
                  <button
                    type="button"
                    key={starOpt}
                    onClick={() => setReviewFilterRating(starOpt)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      reviewFilterRating === starOpt
                        ? "bg-[#203746] text-white"
                        : "bg-[#EEF2F0] text-[#203746]"
                    }`}
                  >
                    {starOpt === "All" ? "All Stars" : `${starOpt} ★`}
                  </button>
                ))}
              </div>
            </div>

            {filteredReviews.length === 0 ? (
              <p className="text-sm text-[#72858D] py-8 text-center">
                এখনো কোনো রেটিং বা কমেন্ট জমা পড়েনি।
              </p>
            ) : (
              <div className="space-y-3">
                {filteredReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-4 rounded-2xl border border-[#E6ECE9] bg-[#FAFDFB] flex flex-wrap items-start justify-between gap-4"
                  >
                    <div className="space-y-1 text-xs max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm text-[#203746]">
                          {rev.customer_name}
                        </strong>
                        <span className="text-amber-500 font-bold">
                          {"★".repeat(rev.rating)} ({rev.rating}/5)
                        </span>
                        <span className="text-[#72858D]">
                          · {getProductNameById(rev.product_id)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6A7E87]">
                        {rev.customer_email} · {rev.customer_phone}
                        {rev.created_at
                          ? ` · ${new Date(rev.created_at).toLocaleString()}`
                          : ""}
                      </div>
                      {rev.comment && (
                        <p className="text-sm text-[#2A3E4A] pt-1">
                          “{rev.comment}”
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteReview(rev.id)}
                      className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-medium cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "payments" && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white p-6 rounded-3xl border border-[#E6ECE9] max-w-3xl space-y-4"
          >
            <h2 style={adminHeadingStyle} className="text-2xl text-[#203746]">
              Advance Payment, Mobile Banking &amp; WhatsApp Settings
            </h2>
            <p className="text-xs text-[#6A7E87]">
              এখানে সেট করা নম্বরগুলো চেকআউট পেজে কাস্টমারদের দেখাবে এবং Cash on
              Delivery বন্ধ থাকবে।
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  bKash Number
                </label>
                <input
                  value={settings.bkashNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, bkashNumber: e.target.value })
                  }
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Nagad Number
                </label>
                <input
                  value={settings.nagadNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, nagadNumber: e.target.value })
                  }
                  placeholder="018XXXXXXXX"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Rocket Number
                </label>
                <input
                  value={settings.rocketNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, rocketNumber: e.target.value })
                  }
                  placeholder="019XXXXXXXX"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  নির্ধারিত Advance Payment (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.advancePaymentAmount}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      advancePaymentAmount: Number(e.target.value),
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  ডেলিভারি চার্জ (ঢাকার ভিতরে ৳)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.deliveryFeeInsideDhaka}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryFeeInsideDhaka: Number(e.target.value),
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  ডেলিভারি চার্জ (ঢাকার বাইরে ৳)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.deliveryFeeOutsideDhaka}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      deliveryFeeOutsideDhaka: Number(e.target.value),
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Advance Payment নির্দেশনা (Checkout-এ দেখাবে)
              </label>
              <textarea
                rows={2}
                value={settings.advancePaymentNote}
                onChange={(e) =>
                  setSettings({ ...settings, advancePaymentNote: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                WhatsApp Support নম্বর (Country Code সহ, যেমন: 8801700000000)
              </label>
              <input
                value={settings.whatsappNumber}
                onChange={(e) =>
                  setSettings({ ...settings, whatsappNumber: e.target.value })
                }
                placeholder="8801700000000"
                className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
              />
            </div>

            <button
              type="submit"
              className="px-6 py-3 rounded-full bg-[#203746] hover:bg-[#162733] text-white text-xs font-semibold transition cursor-pointer"
            >
              Save Payment &amp; WhatsApp Settings
            </button>
          </form>
        )}

        {activeTab === "editor" && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white p-6 rounded-3xl border border-[#E6ECE9] max-w-4xl space-y-5"
          >
            <h2 style={adminHeadingStyle} className="text-2xl text-[#203746]">
              Website Editor, Banner Photo/Video &amp; Live Theme
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Website নাম (Main Title)
                </label>
                <input
                  value={settings.siteName}
                  onChange={(e) =>
                    setSettings({ ...settings, siteName: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Sub-Name (Logo Subtitle)
                </label>
                <input
                  value={settings.siteSubName}
                  onChange={(e) =>
                    setSettings({ ...settings, siteSubName: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Website Tagline
              </label>
              <input
                value={settings.tagline}
                onChange={(e) =>
                  setSettings({ ...settings, tagline: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[#FAFDFB] border border-[#E6ECE9]">
              <label className="block text-xs font-bold mb-2">
                Logo পরিবর্তন (URL দিন অথবা ছবি আপলোড করুন)
              </label>
              <input
                placeholder="https://... (খালি রাখলে টেক্সট লোগো দেখাবে)"
                value={settings.logoUrl}
                onChange={(e) =>
                  setSettings({ ...settings, logoUrl: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm bg-white"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleMediaFileUpload(e.target.files, "logo")}
                className="mt-2 text-xs text-[#5E727B]"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[#FAFDFB] border border-[#E6ECE9] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold">
                  🎬 Hero Banner (ছবি অথবা ভিডিও আপলোড/URL)
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={showHeroBanner}
                    onChange={(e) => setShowHeroBanner(e.target.checked)}
                  />
                  Hero Banner দেখান
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Media Type
                  </label>
                  <select
                    value={heroMediaType}
                    onChange={(e) =>
                      setHeroMediaType(e.target.value as "image" | "video")
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                  >
                    <option value="image">Image (ছবি)</option>
                    <option value="video">Video (ভিডিও)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold mb-1">
                    Banner Image বা Video URL
                  </label>
                  <input
                    value={heroMediaUrl}
                    onChange={(e) => {
                      setHeroMediaUrl(e.target.value);
                      setSettings({
                        ...settings,
                        heroBannerUrl: e.target.value,
                      });
                    }}
                    placeholder="https://... (ছবি বা .mp4 ভিডিও লিংক)"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  ডিভাইস থেকে ছবি বা ভিডিও ফাইল আপলোড করুন
                </label>
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm,video/ogg"
                  onChange={(e) =>
                    handleMediaFileUpload(e.target.files, "hero_banner")
                  }
                  className="text-xs text-[#5E727B]"
                />
              </div>

              {heroMediaUrl && (
                <div className="pt-1">
                  {heroMediaType === "video" ? (
                    <video
                      src={withCacheBust(heroMediaUrl, mediaVersion)}
                      controls
                      muted
                      className="w-full max-h-48 rounded-xl object-cover bg-black"
                    />
                  ) : (
                    <img
                      src={withCacheBust(heroMediaUrl, mediaVersion)}
                      alt="Hero Preview"
                      className="w-full max-h-48 rounded-xl object-cover"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#FAFDFB] border border-[#E6ECE9] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold">
                  🏷️ Special Offer / Discount Banner (ছবি বা ভিডিও)
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={showDiscountBanner}
                    onChange={(e) => setShowDiscountBanner(e.target.checked)}
                  />
                  Offer Banner দেখান
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Subtitle
                  </label>
                  <input
                    value={discountSubtitle}
                    onChange={(e) => setDiscountSubtitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Offer Title
                  </label>
                  <input
                    value={discountTitle}
                    onChange={(e) => setDiscountTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Offer Description
                </label>
                <input
                  value={discountDescription}
                  onChange={(e) => setDiscountDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Media Type
                  </label>
                  <select
                    value={discountMediaType}
                    onChange={(e) =>
                      setDiscountMediaType(e.target.value as "image" | "video")
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                  >
                    <option value="image">Image (ছবি)</option>
                    <option value="video">Video (ভিডিও)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold mb-1">
                    Offer Banner Image বা Video URL
                  </label>
                  <input
                    value={discountMediaUrl}
                    onChange={(e) => setDiscountMediaUrl(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  ডিভাইস থেকে Offer Banner ছবি বা ভিডিও আপলোড করুন
                </label>
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm,video/ogg"
                  onChange={(e) =>
                    handleMediaFileUpload(e.target.files, "discount_banner")
                  }
                  className="text-xs text-[#5E727B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Website-এর Font পরিবর্তন
                </label>
                <select
                  value={settings.fontFamily}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      fontFamily: e.target.value as StoreSettings["fontFamily"],
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-xs bg-white"
                >
                  <option value="Hind Siliguri + Playfair Display">
                    Hind Siliguri + Playfair Display (Bangla &amp; Editorial)
                  </option>
                  <option value="DM Sans + Playfair Display">
                    DM Sans + Playfair Display (Modern Clean)
                  </option>
                  <option value="Inter + Cormorant Garamond">
                    Inter + Cormorant Garamond (Luxury Editorial)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Primary Theme Color
                </label>
                <input
                  type="color"
                  value={settings.primaryColor}
                  onChange={(e) =>
                    setSettings({ ...settings, primaryColor: e.target.value })
                  }
                  className="w-full h-10 rounded-xl border border-[#D8E2DE] p-1 bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Hero Banner Accent Color
                </label>
                <input
                  type="color"
                  value={settings.accentBgColor}
                  onChange={(e) =>
                    setSettings({ ...settings, accentBgColor: e.target.value })
                  }
                  className="w-full h-10 rounded-xl border border-[#D8E2DE] p-1 bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Hero Headline Line 1
                </label>
                <input
                  value={settings.heroTitleLine1}
                  onChange={(e) =>
                    setSettings({ ...settings, heroTitleLine1: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Hero Headline Italic
                </label>
                <input
                  value={settings.heroTitleItalic}
                  onChange={(e) =>
                    setSettings({ ...settings, heroTitleItalic: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Hero Description
              </label>
              <input
                value={settings.heroDescription}
                onChange={(e) =>
                  setSettings({ ...settings, heroDescription: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-[#D8E2DE] text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={settings.showTrustBar}
                  onChange={(e) =>
                    setSettings({ ...settings, showTrustBar: e.target.checked })
                  }
                />
                Trust Features Bar দেখান
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={settings.showStorySection}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      showStorySection: e.target.checked,
                    })
                  }
                />
                Brand Story Section দেখান
              </label>
            </div>

            <button
              type="submit"
              className="px-6 py-3 rounded-full bg-[#203746] hover:bg-[#162733] text-white text-xs font-semibold transition cursor-pointer"
            >
              Save Website Design &amp; Content
            </button>
          </form>
        )}

        {activeTab === "backup" && (
          <div className="bg-white p-6 rounded-3xl border border-[#E6ECE9] max-w-3xl space-y-5">
            <h2 style={adminHeadingStyle} className="text-2xl text-[#203746]">
              Google Drive OAuth Connection &amp; Daily Full Backup
            </h2>
            <p className="text-xs text-[#6A7E87] leading-relaxed">
              আপনার স্টোরের সকল Products, Orders, Customer Profiles, Reviews
              এবং Website Settings ব্যাকআপ হিসেবে সংরক্ষিত হবে।
            </p>

            <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#E0EAE7] flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs">
                <strong>Google Drive Status: </strong>
                {settings.googleDriveConnected ? (
                  <span className="text-emerald-800 font-bold">
                    ✅ Connected (
                    {settings.googleDriveEmail || "Authorized Drive Account"})
                  </span>
                ) : (
                  <span className="text-amber-800 font-semibold">
                    ⚠️ Not Connected
                  </span>
                )}
                <div className="text-[#72858D] mt-1">
                  Last Full Backup:{" "}
                  {settings.lastBackupAt
                    ? new Date(settings.lastBackupAt).toLocaleString()
                    : "এখনো ব্যাকআপ নেওয়া হয়নি"}
                </div>
              </div>

              <a
                href="/api/auth/google-drive"
                className="px-5 py-2.5 rounded-full bg-[#203746] hover:bg-[#162733] text-white text-xs font-semibold transition"
              >
                {settings.googleDriveConnected
                  ? "Reconnect Google Drive"
                  : "Connect Google Drive (OAuth)"}
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={settings.dailyBackupEnabled}
                  onChange={(e) => {
                    const next = {
                      ...settings,
                      dailyBackupEnabled: e.target.checked,
                    };
                    setSettings(next);
                    localStorage.setItem(
                      "ibro_store_settings",
                      JSON.stringify(next)
                    );
                  }}
                />
                Enable Automated Daily Full Backup (Every 24 Hours)
              </label>

              <button
                type="button"
                disabled={runningBackup}
                onClick={handleTriggerBackup}
                className="px-5 py-2.5 rounded-full bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition cursor-pointer"
              >
                {runningBackup ? "ব্যাকআপ তৈরি হচ্ছে..." : "Run Full Backup Now"}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
