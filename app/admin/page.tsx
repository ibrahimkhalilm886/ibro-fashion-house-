"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SETTINGS,
  OrderRecord,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";
import { getSupabaseClient } from "@/lib/supabase";
import { AdminCustomersPanel } from "@/components/AdminCustomersPanel";

type AdminTab =
  | "products"
  | "orders"
  | "customers"
  | "reviews"
  | "analytics"
  | "payments"
  | "editor"
  | "backup";

interface BannerSlideItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  buttonText: string;
  buttonLink: string;
  mediaType: "image" | "video" | "3d_video";
  mediaUrl: string;
  isActive: boolean;
  sortOrder: number;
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

interface SearchLogItem {
  id: string;
  query: string;
  referrer?: string;
  created_at: string;
}

function withCacheBust(url: string, versionKey?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const v = versionKey ?? Date.now();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(v))}`;
}

function detectMediaType(url: string, mime?: string): "image" | "video" | "3d_video" {
  const lower = (url || "").toLowerCase();
  if (mime?.includes("gltf") || mime?.includes("glb") || /\.(glb|gltf)(\?|$)/i.test(lower)) {
    return "3d_video";
  }
  if (mime?.startsWith("video/") || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(lower)) {
    return "video";
  }
  return "image";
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

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [pendingDeleteOrderId, setPendingDeleteOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [reviews, setReviews] = useState<ProductReviewItem[]>([]);
  const [searchLogs, setSearchLogs] = useState<SearchLogItem[]>([]);
  const [reviewFilterRating, setReviewFilterRating] = useState<string>("All");

  // Product Form State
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

  // Multi-Banner & 3D Video State
  const [banners, setBanners] = useState<BannerSlideItem[]>([
    {
      id: "hero_banner_1",
      title: DEFAULT_SETTINGS.heroTitleLine1 || "Elevated Essentials",
      subtitle: DEFAULT_SETTINGS.heroBadge || "NEW COLLECTION",
      description: DEFAULT_SETTINGS.heroDescription || "",
      buttonText: "Shop Now",
      buttonLink: "#shop",
      mediaType: "image",
      mediaUrl: DEFAULT_SETTINGS.heroBannerUrl || "",
      isActive: true,
      sortOrder: 0,
    },
  ]);

  const [showDiscountBanner, setShowDiscountBanner] = useState(false);
  const [discountMediaType, setDiscountMediaType] = useState<"image" | "video" | "3d_video">("image");
  const [discountMediaUrl, setDiscountMediaUrl] = useState("");
  const [discountSubtitle, setDiscountSubtitle] = useState("SPECIAL OFFER");
  const [discountTitle, setDiscountTitle] = useState("Up to 50% Off");
  const [discountDescription, setDiscountDescription] = useState(
    "Refresh your wardrobe with our exclusive seasonal sale across curated essentials."
  );

  const [runningBackup, setRunningBackup] = useState(false);

  const navy = settings.primaryColor || "#0F2537";
  const gold = "#D4AF37";
  const creamBg = "#FAF7F2";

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

  const syncPublishedCache = (list: ProductItem[]) => {
    const activeOnly = list.filter((item) => Boolean(item.active));
    localStorage.setItem("ibro_store_products", JSON.stringify(list));
    localStorage.setItem("ibro_published_products", JSON.stringify(activeOnly));
  };

  const syncBannerStateFromSettings = (s: StoreSettings) => {
    const anyS = s as StoreSettings & {
      banners?: BannerSlideItem[];
      heroMediaType?: "image" | "video" | "3d_video";
      showHeroBanner?: boolean;
      showDiscountBanner?: boolean;
      discountMediaType?: "image" | "video" | "3d_video";
      discountBannerUrl?: string;
      discountBannerSubtitle?: string;
      discountBannerTitle?: string;
      discountBannerDescription?: string;
    };

    if (Array.isArray(anyS.banners) && anyS.banners.length > 0) {
      setBanners(
        [...anyS.banners].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      );
    } else if (s.heroBannerUrl) {
      setBanners([
        {
          id: "hero_banner_1",
          title: `${s.heroTitleLine1 || ""} ${s.heroTitleItalic || ""}`.trim(),
          subtitle: s.heroBadge || "NEW COLLECTION",
          description: s.heroDescription || "",
          buttonText: "Shop Now",
          buttonLink: "#shop",
          mediaType: anyS.heroMediaType || detectMediaType(s.heroBannerUrl),
          mediaUrl: s.heroBannerUrl,
          isActive: anyS.showHeroBanner !== false,
          sortOrder: 0,
        },
      ]);
    }

    if (typeof anyS.showDiscountBanner === "boolean") {
      setShowDiscountBanner(anyS.showDiscountBanner);
    }
    if (anyS.discountBannerUrl) {
      setDiscountMediaUrl(anyS.discountBannerUrl);
      setDiscountMediaType(
        anyS.discountMediaType || detectMediaType(anyS.discountBannerUrl)
      );
    }
    if (anyS.discountBannerSubtitle) setDiscountSubtitle(anyS.discountBannerSubtitle);
    if (anyS.discountBannerTitle) setDiscountTitle(anyS.discountBannerTitle);
    if (anyS.discountBannerDescription) setDiscountDescription(anyS.discountBannerDescription);
  };

  const loadAdminData = async () => {
    const stamp = Date.now();
    setMediaVersion(stamp);

    try {
      const [pRes, oRes, sRes, logRes] = await Promise.all([
        fetch(`/api/products?all=1&t=${stamp}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/orders?t=${stamp}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/settings?t=${stamp}`, { cache: "no-store" }).catch(() => null),
        fetch(`/api/search-log?t=${stamp}`, { cache: "no-store" }).catch(() => null),
      ]);

      let gotProducts = false;
      if (pRes && pRes.ok) {
        const d = await pRes.json();
        setDbConnected(Boolean(d.configured));
        if (d.configured && Array.isArray(d.products)) {
          gotProducts = true;
          setProducts(d.products);
          syncPublishedCache(d.products);
        }
      }
      if (!gotProducts) {
        const localP = localStorage.getItem("ibro_store_products");
        if (localP) {
          const parsed = JSON.parse(localP) as ProductItem[];
          setProducts(parsed);
          syncPublishedCache(parsed);
        }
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

      if (logRes && logRes.ok) {
        const logData = await logRes.json();
        if (Array.isArray(logData.logs)) {
          setSearchLogs(logData.logs);
        }
      }

      const supabase = getSupabaseClient();
      if (supabase) {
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
          localStorage.setItem("ibro_product_reviews", JSON.stringify(mappedRev));
        }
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
          const appRole = data.user.app_metadata?.role;
          const userRole = data.user.user_metadata?.role;
          const isAdmin =
            appRole === "admin" ||
            appRole === "super_admin" ||
            userRole === "admin";
          if (!isAdmin) {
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

  const uploadSingleFile = async (file: File, suffix: string): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    }).catch(() => null);

    if (res && res.ok) {
      const data = await res.json();
      if (data.url) return withCacheBust(data.url, suffix);
    }

    return await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsDataURL(file);
    });
  };

  const handleMediaFileUpload = async (
    files: FileList | null,
    target: "product" | "logo" | "discount_banner" | "bulk_banners",
    bannerId?: string
  ) => {
    if (!files || files.length === 0) return;
    setUploadingImg(true);
    const uploadStamp = Date.now();
    try {
      if (target === "bulk_banners") {
        const newSlides: BannerSlideItem[] = [];
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const url = await uploadSingleFile(file, `${uploadStamp}-${i}`);
          const mType = detectMediaType(file.name, file.type);
          newSlides.push({
            id: `banner_${uploadStamp}_${i}`,
            title: `Banner Slide ${banners.length + i + 1}`,
            subtitle: "FEATURED",
            description: "",
            buttonText: "Shop Now",
            buttonLink: "#shop",
            mediaType: mType,
            mediaUrl: url,
            isActive: true,
            sortOrder: banners.length + i,
          });
        }
        setBanners((prev) => [...prev, ...newSlides]);
        setMediaVersion(uploadStamp);
        setStatusMsg(`✅ একসাথে ${newSlides.length}টি ব্যানার/ভিডিও আপলোড হয়েছে! সেভ করতে নিচে Save বাটনে ক্লিক করুন।`);
        return;
      }

      if (bannerId) {
        const file = files[0];
        const url = await uploadSingleFile(file, `${uploadStamp}-single`);
        const mType = detectMediaType(file.name, file.type);
        setBanners((prev) =>
          prev.map((b) =>
            b.id === bannerId ? { ...b, mediaUrl: url, mediaType: mType } : b
          )
        );
        setMediaVersion(uploadStamp);
        setStatusMsg("✅ ব্যানার মিডিয়া আপলোড হয়েছে!");
        return;
      }

      const uploadedUrls: string[] = [];
      let detectedType: "image" | "video" | "3d_video" = "image";

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        detectedType = detectMediaType(file.name, file.type);
        const url = await uploadSingleFile(file, `${uploadStamp}-${i}`);
        uploadedUrls.push(url);
      }

      setMediaVersion(uploadStamp);

      if (target === "product") {
        setPImages((prev) => [...prev, ...uploadedUrls]);
      } else if (target === "logo" && uploadedUrls[0]) {
        setSettings((prev) => ({ ...prev, logoUrl: uploadedUrls[0] }));
      } else if (target === "discount_banner" && uploadedUrls[0]) {
        setDiscountMediaType(detectedType);
        setDiscountMediaUrl(uploadedUrls[0]);
      }
      setStatusMsg("✅ মিডিয়া সফলভাবে আপলোড হয়েছে!");
    } catch {
      setStatusMsg("⚠️ মিডিয়া আপলোডে সমস্যা হয়েছে।");
    } finally {
      setUploadingImg(false);
    }
  };

  const addEmptyBannerSlide = () => {
    setBanners((prev) => [
      ...prev,
      {
        id: `banner_${Date.now()}`,
        title: `New Banner ${prev.length + 1}`,
        subtitle: "EXCLUSIVE",
        description: "",
        buttonText: "Explore Now",
        buttonLink: "#shop",
        mediaType: "image",
        mediaUrl: "",
        isActive: true,
        sortOrder: prev.length,
      },
    ]);
  };

  const moveBannerSlide = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= banners.length) return;
    setBanners((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next.map((item, idx) => ({ ...item, sortOrder: idx }));
    });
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
    setPActive(Boolean(p.active));
    setActiveTab("products");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const existing = editingProductId
      ? products.find((item) => item.id === editingProductId)
      : null;

    const productObj: ProductItem = {
      id: editingProductId || `prod-${Date.now()}`,
      sku: pSku.trim() || `IBRO-${Math.floor(1000 + Math.random() * 9000)}`,
      name: pName.trim(),
      slug:
        existing?.slug ||
        `${pName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`,
      description: pDescription.trim(),
      category: pCategory.trim(),
      gender: pGender,
      price: Number(pPrice),
      compare_at_price: pComparePrice ? Number(pComparePrice) : undefined,
      image_urls: pImages.length > 0 ? pImages : [],
      sizes: pSizes.split(",").map((s) => s.trim()).filter(Boolean),
      colors: pColors.split(",").map((c) => c.trim()).filter(Boolean),
      stock: Number(pStock),
      active: Boolean(pActive),
    };

    const res = await fetch("/api/products", {
      method: editingProductId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(productObj),
    }).catch(() => null);

    if (res && !res.ok) {
      const errData = await res.json().catch(() => ({}));
      const updatedList = editingProductId
        ? products.map((item) => (item.id === editingProductId ? productObj : item))
        : [productObj, ...products];
      setProducts(updatedList);
      syncPublishedCache(updatedList);
      setStatusMsg(`⚠️ লোকাল ব্রাউজারে সেভ হয়েছে: ${errData.error || "Supabase Env চেক করুন"}`);
    } else {
      await loadAdminData();
      setStatusMsg(
        productObj.active
          ? "✅ প্রোডাক্ট পাবলিক করা হয়েছে (সব ডিভাইসে দৃশ্যমান)!"
          : "✅ প্রোডাক্ট সেভ হয়েছে (বর্তমানে Hidden অবস্থায় আছে)।"
      );
    }
    resetProductForm();
  };

  const handleToggleProductVisibility = async (p: ProductItem) => {
    const updated = { ...p, active: !p.active };
    const updatedList = products.map((item) => (item.id === p.id ? updated : item));
    setProducts(updatedList);
    syncPublishedCache(updatedList);

    await fetch("/api/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    }).catch(() => null);

    await loadAdminData();
    setStatusMsg(
      updated.active
        ? "🌐 প্রোডাক্টটি পাবলিক/Visible করা হয়েছে!"
        : "🙈 প্রোডাক্টটি কাস্টমার পেজ থেকে Hide করা হয়েছে।"
    );
  };

  const handleDeleteProduct = async (p: ProductItem) => {
    if (!confirm("আপনি কি নিশ্চিতভাবে এই প্রোডাক্টটি ডিলিট করতে চান?")) return;

    await fetch(
      `/api/products?id=${encodeURIComponent(p.id)}&sku=${encodeURIComponent(p.sku)}`,
      { method: "DELETE", cache: "no-store" }
    ).catch(() => null);

    const updatedList = products.filter((item) => item.id !== p.id);
    setProducts(updatedList);
    syncPublishedCache(updatedList);
    await loadAdminData();
    setStatusMsg("🗑️ প্রোডাক্টটি ডিলিট করা হয়েছে।");
  };

  const handleUpdateOrder = async (
    orderId: string,
    patch: Partial<Pick<OrderRecord, "order_status" | "payment_status">>
  ) => {
    const updatedOrders = orders.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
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
    try {
      const params = new URLSearchParams();
      if (order.id) params.set("id", String(order.id));
      if (order.order_number) params.set("order_number", String(order.order_number));

      await fetch(`/api/orders?${params.toString()}`, {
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
      await loadAdminData();
      setStatusMsg(`🗑️ অর্ডার (${order.order_number}) ডিলিট করা হয়েছে।`);
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm("আপনি কি এই রিভিউটি মুছে ফেলতে চান?")) return;
    const supabase = getSupabaseClient();
    if (supabase) await supabase.from("product_reviews").delete().eq("id", reviewId);
    const nextReviews = reviews.filter((r) => r.id !== reviewId);
    setReviews(nextReviews);
    localStorage.setItem("ibro_product_reviews", JSON.stringify(nextReviews));
    setStatusMsg("🗑️ রিভিউটি মুছে ফেলা হয়েছে।");
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstActiveBanner = banners.find((b) => b.isActive) || banners[0];

    const fullPayload = {
      ...settings,
      heroBannerUrl: firstActiveBanner?.mediaUrl || settings.heroBannerUrl,
      heroMediaType: firstActiveBanner?.mediaType || "image",
      showHeroBanner: Boolean(firstActiveBanner?.isActive),
      banners,
      showDiscountBanner,
      discountMediaType,
      discountBannerUrl: discountMediaUrl,
      discountBannerSubtitle: discountSubtitle,
      discountBannerTitle: discountTitle,
      discountBannerDescription: discountDescription,
    };

    setSettings(fullPayload as StoreSettings);
    localStorage.setItem("ibro_store_settings", JSON.stringify(fullPayload));

    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_settings", settings: fullPayload }),
    }).catch(() => null);

    const supabase = getSupabaseClient();
    if (supabase) {
      const bannerUpserts = banners.map((b, idx) => ({
        id: b.id,
        media_type: b.mediaType,
        media_url: b.mediaUrl,
        subtitle: b.subtitle,
        title: b.title,
        description: b.description,
        button_text: b.buttonText,
        button_link: b.buttonLink,
        is_active: b.isActive,
        sort_order: idx,
      }));
      await supabase.from("site_banners").upsert([
        ...bannerUpserts,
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
    setStatusMsg("✅ ওয়েবসাইট ডিজাইন, মাল্টি-ব্যানার, থ্রিডি ভিডিও ও সেটিংস সফলভাবে সেভ হয়েছে!");
  };

  const handleTriggerBackup = async () => {
    setRunningBackup(true);
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ products, orders, settings, banners, reviews, searchLogs }),
      });
      const data = await res.json();
      if (data.uploadedToDrive) {
        const nextSettings = { ...settings, lastBackupAt: new Date().toISOString() };
        setSettings(nextSettings);
        localStorage.setItem("ibro_store_settings", JSON.stringify(nextSettings));
        setStatusMsg(`✅ Google Drive-এ ব্যাকআপ সম্পন্ন হয়েছে! File: ${data.fileName}`);
      } else {
        const blob = new Blob([JSON.stringify(data.backupPayload, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = data.fileName || `IBRO_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMsg("📦 লোকাল ব্যাকআপ ফাইল ডাউনলোড হয়েছে।");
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

  const filteredReviews = reviews.filter((r) =>
    reviewFilterRating === "All" ? true : String(r.rating) === reviewFilterRating
  );
  const publicCount = products.filter((p) => Boolean(p.active)).length;

  const adminFontStyle: React.CSSProperties = {
    fontFamily: "'Hind Siliguri', 'DM Sans', sans-serif",
  };
  const adminHeadingStyle: React.CSSProperties = {
    fontFamily: "'Playfair Display', 'Hind Siliguri', serif",
  };

  if (!isAuthenticated) {
    return (
      <main
        style={{ ...adminFontStyle, backgroundColor: creamBg }}
        className="min-h-screen flex items-center justify-center p-5"
      >
        <div className="w-full max-w-md bg-white p-8 rounded-3xl shadow-xl border border-[#E6DFD3]">
          <Link href="/" className="text-xs font-semibold hover:underline" style={{ color: gold }}>
            ← Back to Store
          </Link>
          <p className="mt-6 text-[11px] uppercase tracking-[0.22em] font-bold" style={{ color: gold }}>
            RESTRICTED ADMIN ACCESS
          </p>
          <h1 style={{ ...adminHeadingStyle, color: navy }} className="mt-1 text-3xl font-bold">
            Admin Login
          </h1>
          <p className="mt-2 text-xs text-[#5A6F78]">
            শুধুমাত্র অনুমোদিত Admin ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।
          </p>

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: navy }}>
                Admin Email
              </label>
              <input
                type="email"
                required
                placeholder="admin@ibrofashion.com"
                value={adminEmailInput}
                onChange={(e) => setAdminEmailInput(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: navy }}>
                Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm focus:outline-none"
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
              style={{ backgroundColor: navy }}
              className="w-full py-3 rounded-full text-white text-xs font-semibold tracking-wide transition hover:opacity-95 cursor-pointer"
            >
              {authLoading ? "যাচাই করা হচ্ছে..." : "Login to Admin Dashboard"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const navItems: { id: AdminTab; label: string }[] = [
    { id: "products", label: `📦 Products (${products.length})` },
    { id: "orders", label: `🛍️ Orders (${orders.length})` },
    { id: "customers", label: "👥 Customers & Security" },
    { id: "editor", label: `🎬 Multi-Banner & 3D (${banners.length})` },
    { id: "payments", label: "💳 Payments & WhatsApp" },
    { id: "reviews", label: `⭐ Reviews (${reviews.length})` },
    { id: "analytics", label: `🔍 Analytics (${searchLogs.length})` },
    { id: "backup", label: "☁️ Drive Backup" },
  ];

  return (
    <main
      style={{ ...adminFontStyle, backgroundColor: creamBg, color: navy }}
      className="min-h-screen"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-6 pb-24">
        {/* Top Executive Header */}
        <header
          style={{ backgroundColor: navy }}
          className="rounded-3xl border border-[#24415A] p-5 md:p-6 flex flex-wrap items-center justify-between gap-4 text-white shadow-lg"
        >
          <div>
            <Link href="/" style={{ color: gold }} className="text-xs font-semibold hover:underline">
              ← View Live Storefront
            </Link>
            <h1 style={adminHeadingStyle} className="mt-1 text-2xl md:text-3xl font-semibold">
              {settings.siteName} Control Hub
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              style={{ backgroundColor: "rgba(212, 175, 55, 0.16)", color: gold }}
              className="text-xs font-semibold border border-[#D4AF37]/40 px-3.5 py-1.5 rounded-full"
            >
              ● Public Items: {publicCount} / {products.length}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition cursor-pointer"
            >
              Logout
            </button>
          </div>
        </header>

        {/* KPI Overview Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mt-5">
          <div className="bg-white rounded-2xl border border-[#E6DFD3] p-4 shadow-xs">
            <span className="text-[11px] uppercase tracking-wider text-[#6E828B] font-semibold">
              Public / Total Products
            </span>
            <div className="mt-1 text-2xl font-bold">{publicCount} / {products.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6DFD3] p-4 shadow-xs">
            <span className="text-[11px] uppercase tracking-wider text-[#6E828B] font-semibold">
              Total Orders
            </span>
            <div className="mt-1 text-2xl font-bold">{orders.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6DFD3] p-4 shadow-xs">
            <span className="text-[11px] uppercase tracking-wider text-[#6E828B] font-semibold">
              Active Banners / 3D
            </span>
            <div className="mt-1 text-2xl font-bold" style={{ color: gold }}>
              {banners.filter((b) => b.isActive).length} / {banners.length}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E6DFD3] p-4 shadow-xs">
            <span className="text-[11px] uppercase tracking-wider text-[#6E828B] font-semibold">
              Reviews &amp; Searches
            </span>
            <div className="mt-1 text-2xl font-bold">
              {reviews.length} · {searchLogs.length}
            </div>
          </div>
        </div>

        {/* Navigation Pill Bar */}
        <nav className="flex flex-wrap gap-2 mt-5 mb-5">
          {navItems.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setStatusMsg("");
              }}
              style={
                activeTab === tab.id
                  ? { backgroundColor: navy, color: "#FFFFFF" }
                  : undefined
              }
              className={`px-4 py-2.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                activeTab === tab.id
                  ? "shadow-sm ring-1 ring-[#D4AF37]/60"
                  : "bg-white text-[#0F2537] border border-[#E6DFD3] hover:border-[#D4AF37]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {dbConnected === false && (
          <div className="mb-4 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
            ⚠️ <strong>Database Sync Warning:</strong> Supabase Environment Variables চেক করুন।
          </div>
        )}

        {statusMsg && (
          <div className="mb-5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-900">
            {statusMsg}
          </div>
        )}

        {/* PRODUCTS TAB */}
        {activeTab === "products" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveProduct}
              className="lg:col-span-5 bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-3.5"
            >
              <h2 style={adminHeadingStyle} className="text-xl font-semibold">
                {editingProductId ? "✏️ প্রোডাক্ট এডিট করুন" : "➕ নতুন প্রোডাক্ট যোগ করুন"}
              </h2>

              <div>
                <label className="block text-xs font-semibold mb-1">প্রোডাক্টের নাম *</label>
                <input
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">SKU *</label>
                  <input
                    required
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Stock *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <input
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Section</label>
                  <select
                    value={pGender}
                    onChange={(e) => setPGender(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] text-sm bg-white"
                  >
                    <option value="Men">Men</option>
                    <option value="Women">Women</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">বিক্রয় মূল্য (৳) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Compare Price (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={pComparePrice}
                    onChange={(e) => setPComparePrice(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Sizes</label>
                  <input
                    value={pSizes}
                    onChange={(e) => setPSizes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Colors</label>
                  <input
                    value={pColors}
                    onChange={(e) => setPColors(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={pDescription}
                  onChange={(e) => setPDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD4C5] bg-[#FAF7F2] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">একাধিক ছবি আপলোড করুন</label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleMediaFileUpload(e.target.files, "product")}
                  className="text-xs text-[#5E727B]"
                />
                {uploadingImg && <p className="text-xs mt-1">আপলোড হচ্ছে...</p>}
                {pImages.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {pImages.map((img, idx) => (
                      <div key={idx} className="relative">
                        <img
                          src={withCacheBust(img, mediaVersion)}
                          alt="Preview"
                          className="w-16 h-16 object-cover rounded-xl border border-[#E6DFD3]"
                        />
                        <button
                          type="button"
                          onClick={() => setPImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] flex items-center justify-center cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input type="checkbox" checked={pActive} onChange={(e) => setPActive(e.target.checked)} />
                পাবলিক / দৃশ্যমান (Public) করুন
              </label>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="submit"
                  style={{ backgroundColor: navy }}
                  className="px-6 py-2.5 rounded-full text-white text-xs font-semibold cursor-pointer"
                >
                  {editingProductId ? "Save Changes" : "Publish Product"}
                </button>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="px-4 py-2.5 rounded-full bg-[#FAF7F2] border border-[#DDD4C5] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs">
              <h2 style={adminHeadingStyle} className="text-xl mb-4 font-semibold">
                সকল প্রোডাক্ট ({products.length})
              </h2>
              <div className="space-y-3">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                      p.active ? "bg-[#FAF7F2] border-[#E6DFD3]" : "bg-gray-50 border-gray-200 opacity-70"
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      {p.image_urls?.[0] ? (
                        <img
                          src={withCacheBust(p.image_urls[0], mediaVersion)}
                          alt={p.name}
                          className="w-16 h-16 object-cover rounded-xl border border-[#E6DFD3]"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl border bg-white flex items-center justify-center text-[10px]">
                          No Img
                        </div>
                      )}
                      <div>
                        <div className="text-[11px] text-[#72858D]">
                          SKU: <strong>{p.sku}</strong> · {p.gender} / {p.category}
                        </div>
                        <h3 className="font-semibold text-sm">{p.name}</h3>
                        <div className="text-xs">
                          <strong>৳{p.price}</strong> · Stock: <strong>{p.stock}</strong> ·{" "}
                          <span className={p.active ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>
                            {p.active ? "Public" : "Hidden"}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditProductClick(p)}
                        style={{ backgroundColor: navy }}
                        className="px-3 py-1.5 rounded-lg text-white text-xs font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleProductVisibility(p)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#DDD4C5] text-xs font-medium cursor-pointer"
                      >
                        {p.active ? "Hide" : "Publish"}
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

        {/* ORDERS TAB */}
        {activeTab === "orders" && (
          <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs">
            <h2 style={adminHeadingStyle} className="text-2xl mb-4 font-semibold">
              Order Management ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <p className="text-sm text-[#72858D] py-8 text-center">এখনো কোনো অর্ডার নেই।</p>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const orderKey = order.id || order.order_number;
                  const isConfirmingDelete = pendingDeleteOrderId === orderKey;
                  return (
                    <div key={orderKey} className="border border-[#E6DFD3] rounded-2xl p-4 bg-[#FAF7F2]">
                      <div className="flex flex-wrap justify-between gap-4 border-b border-[#E6DFD3] pb-3">
                        <div>
                          <strong className="text-base">{order.order_number}</strong>
                          <div className="text-xs mt-1">
                            👤 <strong>{order.customer_name}</strong> · 📞 {order.phone}
                          </div>
                          <div className="text-xs text-[#556972]">📍 {order.delivery_address}</div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-2 bg-red-50 px-3 py-1.5 rounded-xl text-xs">
                              <button
                                type="button"
                                disabled={deletingOrderId === orderKey}
                                onClick={() => handleConfirmDeleteOrder(order)}
                                className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteOrderId(null)}
                                className="px-2.5 py-1 rounded bg-white border cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteOrderId(orderKey)}
                              className="px-3 py-1 rounded-xl bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                            >
                              🗑️ Delete
                            </button>
                          )}
                          <div className="bg-white border p-3 rounded-xl text-xs">
                            <div className="font-bold">
                              {order.payment_method} Advance: ৳{order.advance_amount} / Total: ৳{order.total}
                            </div>
                            <select
                              value={order.payment_status}
                              onChange={(e) =>
                                handleUpdateOrder(order.id, {
                                  payment_status: e.target.value as OrderRecord["payment_status"],
                                })
                              }
                              className="mt-1.5 px-2 py-1 rounded border text-xs"
                            >
                              <option value="pending_verification">Pending Verification</option>
                              <option value="verified">✅ Verified</option>
                              <option value="rejected">❌ Rejected</option>
                            </select>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-3">
                        {(["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"] as const).map(
                          (st) => (
                            <button
                              type="button"
                              key={st}
                              onClick={() => handleUpdateOrder(order.id, { order_status: st })}
                              style={
                                order.order_status === st && st !== "Cancelled"
                                  ? { backgroundColor: navy, color: "#fff" }
                                  : undefined
                              }
                              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                                order.order_status === st
                                  ? st === "Cancelled"
                                    ? "bg-red-600 text-white"
                                    : ""
                                  : "bg-white border"
                              }`}
                            >
                              {st}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CUSTOMERS & SECURITY TAB (NEW RBAC + VERIFICATION + LOGIN LOGS) */}
        {activeTab === "customers" && (
          <div className="bg-white p-5 md:p-6 rounded-3xl border border-[#E6DFD3] shadow-xs">
            <h2 style={adminHeadingStyle} className="text-2xl font-semibold mb-1">
              Customer Management &amp; Security Controls
            </h2>
            <p className="text-xs text-[#6A7E87] mb-5">
              Email/WhatsApp Verification, Account Status (Active/Suspended), Profile Edit, Orders এবং Login History।
            </p>
            <AdminCustomersPanel />
          </div>
        )}

        {/* MULTI-BANNER & 3D VIDEO EDITOR TAB */}
        {activeTab === "editor" && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            {/* Bulk Multi-Banner Upload Hero Card */}
            <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 style={adminHeadingStyle} className="text-2xl font-semibold">
                    🎬 Multi-Banner &amp; 3D Video Manager ({banners.length})
                  </h2>
                  <p className="text-xs text-[#6A7E87] mt-1">
                    একসাথে একাধিক ব্যানার ছবি, সাধারণ ভিডিও (MP4/WebM) অথবা 3D ভিডিও/মডেল (.glb/.gltf) আপলোড করুন।
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    style={{ backgroundColor: gold, color: navy }}
                    className="px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer hover:opacity-90 transition"
                  >
                    + Bulk Upload Banners / 3D Videos
                    <input
                      type="file"
                      multiple
                      accept="image/*,video/mp4,video/webm,video/ogg,.glb,.gltf"
                      onChange={(e) => handleMediaFileUpload(e.target.files, "bulk_banners")}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={addEmptyBannerSlide}
                    className="px-4 py-2.5 rounded-full border border-[#DDD4C5] bg-[#FAF7F2] text-xs font-semibold cursor-pointer"
                  >
                    + Add Empty Slide
                  </button>
                </div>
              </div>

              {uploadingImg && (
                <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 text-xs text-sky-900">
                  ⏳ মিডিয়া আপলোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...
                </div>
              )}

              <div className="space-y-4">
                {banners.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className="rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] p-4 md:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DFD3] pb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          style={{ backgroundColor: navy, color: "#fff" }}
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        >
                          Slide #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#6E828B]">
                          {slide.mediaType === "3d_video"
                            ? "🧊 3D Video / Model"
                            : slide.mediaType === "video"
                              ? "🎥 Video"
                              : "🖼️ Image"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs font-semibold mr-2">
                          <input
                            type="checkbox"
                            checked={slide.isActive}
                            onChange={(e) =>
                              setBanners((prev) =>
                                prev.map((b) =>
                                  b.id === slide.id ? { ...b, isActive: e.target.checked } : b
                                )
                              )
                            }
                          />
                          Active
                        </label>
                        <button
                          type="button"
                          onClick={() => moveBannerSlide(idx, -1)}
                          className="w-7 h-7 rounded-lg bg-white border text-xs font-bold cursor-pointer"
                          title="Move Up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBannerSlide(idx, 1)}
                          className="w-7 h-7 rounded-lg bg-white border text-xs font-bold cursor-pointer"
                          title="Move Down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setBanners((prev) => prev.filter((b) => b.id !== slide.id))
                          }
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                      <div className="md:col-span-4">
                        <div className="h-36 rounded-xl border border-[#E6DFD3] bg-white overflow-hidden flex items-center justify-center">
                          {slide.mediaUrl ? (
                            slide.mediaType === "video" ? (
                              <video
                                src={withCacheBust(slide.mediaUrl, mediaVersion)}
                                muted
                                loop
                                autoPlay
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            ) : slide.mediaType === "3d_video" ? (
                              <div className="text-center p-3 text-xs">
                                <div className="text-2xl mb-1">🧊</div>
                                <div className="font-semibold">3D Media Attached</div>
                                <div className="text-[10px] text-[#6E828B] truncate max-w-[180px]">
                                  {slide.mediaUrl}
                                </div>
                              </div>
                            ) : (
                              <img
                                src={withCacheBust(slide.mediaUrl, mediaVersion)}
                                alt={slide.title}
                                className="w-full h-full object-cover"
                              />
                            )
                          ) : (
                            <span className="text-xs text-[#6E828B]">No Media Selected</span>
                          )}
                        </div>
                        <input
                          type="file"
                          accept="image/*,video/mp4,video/webm,video/ogg,.glb,.gltf"
                          onChange={(e) =>
                            handleMediaFileUpload(e.target.files, "bulk_banners", slide.id)
                          }
                          className="mt-2 text-[11px] w-full"
                        />
                      </div>

                      <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">Media Type</label>
                          <select
                            value={slide.mediaType}
                            onChange={(e) =>
                              setBanners((prev) =>
                                prev.map((b) =>
                                  b.id === slide.id
                                    ? {
                                        ...b,
                                        mediaType: e.target.value as BannerSlideItem["mediaType"],
                                      }
                                    : b
                                )
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                          >
                            <option value="image">Image (ছবি)</option>
                            <option value="video">Video (MP4/WebM)</option>
                            <option value="3d_video">3D Video / Model (.glb/.gltf)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">
                            Media URL (অথবা ফাইল আপলোড করুন)
                          </label>
                          <input
                            value={slide.mediaUrl}
                            onChange={(e) =>
                              setBanners((prev) =>
                                prev.map((b) =>
                                  b.id === slide.id ? { ...b, mediaUrl: e.target.value } : b
                                )
                              )
                            }
                            placeholder="https://... (.jpg, .mp4, .glb)"
                            className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">Title</label>
                          <input
                            value={slide.title}
                            onChange={(e) =>
                              setBanners((prev) =>
                                prev.map((b) =>
                                  b.id === slide.id ? { ...b, title: e.target.value } : b
                                )
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">Subtitle</label>
                          <input
                            value={slide.subtitle}
                            onChange={(e) =>
                              setBanners((prev) =>
                                prev.map((b) =>
                                  b.id === slide.id ? { ...b, subtitle: e.target.value } : b
                                )
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold mb-1">Description</label>
                          <input
                            value={slide.description}
                            onChange={(e) =>
                              setBanners((prev) =>
                                prev.map((b) =>
                                  b.id === slide.id ? { ...b, description: e.target.value } : b
                                )
                              )
                            }
                            className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Discount / Offer Banner */}
            <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold">🏷️ Special Offer / Discount Banner</h3>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={showDiscountBanner}
                    onChange={(e) => setShowDiscountBanner(e.target.checked)}
                  />
                  Offer Banner পাবলিক করুন
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  value={discountSubtitle}
                  onChange={(e) => setDiscountSubtitle(e.target.value)}
                  placeholder="Subtitle"
                  className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
                />
                <input
                  value={discountTitle}
                  onChange={(e) => setDiscountTitle(e.target.value)}
                  placeholder="Title"
                  className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
                />
                <input
                  value={discountDescription}
                  onChange={(e) => setDiscountDescription(e.target.value)}
                  placeholder="Description"
                  className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={discountMediaType}
                  onChange={(e) =>
                    setDiscountMediaType(e.target.value as "image" | "video" | "3d_video")
                  }
                  className="px-3 py-2 rounded-xl border text-xs bg-white"
                >
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                  <option value="3d_video">3D Video / Model</option>
                </select>
                <input
                  value={discountMediaUrl}
                  onChange={(e) => setDiscountMediaUrl(e.target.value)}
                  placeholder="Offer Banner URL"
                  className="sm:col-span-2 px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
                />
              </div>
              <input
                type="file"
                accept="image/*,video/mp4,video/webm,video/ogg,.glb,.gltf"
                onChange={(e) => handleMediaFileUpload(e.target.files, "discount_banner")}
                className="text-xs"
              />
            </div>

            <button
              type="submit"
              style={{ backgroundColor: navy }}
              className="px-8 py-3.5 rounded-full text-white text-sm font-semibold shadow-md hover:opacity-95 transition cursor-pointer"
            >
              💾 Save All Banners, 3D Media &amp; Website Settings
            </button>
          </form>
        )}

        {/* PAYMENTS TAB */}
        {activeTab === "payments" && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white p-6 rounded-3xl border border-[#E6DFD3] max-w-3xl space-y-4 shadow-xs"
          >
            <h2 style={adminHeadingStyle} className="text-2xl font-semibold">
              Advance Payment, Mobile Banking &amp; WhatsApp
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <input
                value={settings.bkashNumber}
                onChange={(e) => setSettings({ ...settings, bkashNumber: e.target.value })}
                placeholder="bKash Number"
                className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-sm"
              />
              <input
                value={settings.nagadNumber}
                onChange={(e) => setSettings({ ...settings, nagadNumber: e.target.value })}
                placeholder="Nagad Number"
                className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-sm"
              />
              <input
                value={settings.rocketNumber}
                onChange={(e) => setSettings({ ...settings, rocketNumber: e.target.value })}
                placeholder="Rocket Number"
                className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <input
                type="number"
                value={settings.advancePaymentAmount}
                onChange={(e) =>
                  setSettings({ ...settings, advancePaymentAmount: Number(e.target.value) })
                }
                placeholder="Advance (৳)"
                className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-sm"
              />
              <input
                type="number"
                value={settings.deliveryFeeInsideDhaka}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryFeeInsideDhaka: Number(e.target.value) })
                }
                placeholder="Inside Dhaka (৳)"
                className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-sm"
              />
              <input
                type="number"
                value={settings.deliveryFeeOutsideDhaka}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryFeeOutsideDhaka: Number(e.target.value) })
                }
                placeholder="Outside Dhaka (৳)"
                className="px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-sm"
              />
            </div>
            <input
              value={settings.whatsappNumber}
              onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
              placeholder="WhatsApp (8801...)"
              className="w-full px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-sm"
            />
            <button
              type="submit"
              style={{ backgroundColor: navy }}
              className="px-6 py-3 rounded-full text-white text-xs font-semibold cursor-pointer"
            >
              Save Payment Settings
            </button>
          </form>
        )}

        {/* REVIEWS TAB */}
        {activeTab === "reviews" && (
          <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <h2 style={adminHeadingStyle} className="text-2xl font-semibold">
                Ratings &amp; Reviews ({filteredReviews.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {["All", "5", "4", "3", "2", "1"].map((starOpt) => (
                  <button
                    type="button"
                    key={starOpt}
                    onClick={() => setReviewFilterRating(starOpt)}
                    style={
                      reviewFilterRating === starOpt
                        ? { backgroundColor: navy, color: "#FFFFFF" }
                        : undefined
                    }
                    className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                  >
                    {starOpt === "All" ? "All" : `${starOpt} ★`}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              {filteredReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-2xl border bg-[#FAF7F2] flex flex-wrap justify-between gap-3"
                >
                  <div className="text-xs">
                    <strong className="text-sm">{rev.customer_name}</strong>{" "}
                    <span style={{ color: gold }}>{"★".repeat(rev.rating)}</span> ·{" "}
                    {getProductNameById(rev.product_id)}
                    {rev.comment && <p className="text-sm mt-1">“{rev.comment}”</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteReview(rev.id)}
                    className="px-3 py-1 rounded-lg bg-red-50 text-red-700 text-xs cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ANALYTICS TAB */}
        {activeTab === "analytics" && (
          <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs">
            <h2 style={adminHeadingStyle} className="text-2xl font-semibold mb-4">
              Search Analytics ({searchLogs.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-[#5A6F78]">
                    <th className="py-2.5 px-3">Query</th>
                    <th className="py-2.5 px-3">Referrer</th>
                    <th className="py-2.5 px-3">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {searchLogs.map((log) => (
                    <tr key={log.id} className="border-b border-[#F2ECE3]">
                      <td className="py-2.5 px-3 font-semibold">{log.query}</td>
                      <td className="py-2.5 px-3 text-[#6A7E87]">{log.referrer || "Direct"}</td>
                      <td className="py-2.5 px-3 text-[#6A7E87]">
                        {log.created_at ? new Date(log.created_at).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* BACKUP TAB */}
        {activeTab === "backup" && (
          <div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] max-w-3xl space-y-5 shadow-xs">
            <h2 style={adminHeadingStyle} className="text-2xl font-semibold">
              Google Drive OAuth &amp; Daily Backup
            </h2>
            <div className="p-4 rounded-2xl bg-[#FAF7F2] border flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs">
                <strong>Status: </strong>
                {settings.googleDriveConnected ? (
                  <span className="text-emerald-800 font-bold">✅ Connected</span>
                ) : (
                  <span className="text-amber-800 font-semibold">⚠️ Not Connected</span>
                )}
              </div>
              <a
                href="/api/auth/google-drive"
                style={{ backgroundColor: navy }}
                className="px-5 py-2.5 rounded-full text-white text-xs font-semibold"
              >
                {settings.googleDriveConnected ? "Reconnect Drive" : "Connect Google Drive"}
              </a>
            </div>
            <button
              type="button"
              disabled={runningBackup}
              onClick={handleTriggerBackup}
              className="px-5 py-2.5 rounded-full bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              {runningBackup ? "ব্যাকআপ তৈরি হচ্ছে..." : "Run Full Backup Now"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
