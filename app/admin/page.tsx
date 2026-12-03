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

  const [products, setProducts] = useState<ProductItem[]>([]);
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

  const [heroMediaType, setHeroMediaType] = useState<"image" | "video">("image");
  const [heroMediaUrl, setHeroMediaUrl] = useState(
    DEFAULT_SETTINGS.heroBannerUrl
  );
  const [showHeroBanner, setShowHeroBanner] = useState(true);

  const [showDiscountBanner, setShowDiscountBanner] = useState(false);
  const [discountMediaType, setDiscountMediaType] = useState<"image" | "video">(
    "image"
  );
  const [discountMediaUrl, setDiscountMediaUrl] = useState("");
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

  const syncPublishedCache = (list: ProductItem[]) => {
    const activeOnly = list.filter((item) => Boolean(item.active));
    localStorage.setItem("ibro_store_products", JSON.stringify(list));
    localStorage.setItem("ibro_published_products", JSON.stringify(activeOnly));
  };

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
    setPActive(Boolean(p.active));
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
      image_urls: pImages.length > 0 ? pImages : [],
      sizes: pSizes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      colors: pColors
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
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
        ? products.map((item) =>
            item.id === editingProductId ? productObj : item
          )
        : [productObj, ...products];
      setProducts(updatedList);
      syncPublishedCache(updatedList);
      setStatusMsg(
        `⚠️ লোকাল ব্রাউজারে সেভ হয়েছে, কিন্তু ডাটাবেজে সেভ হয়নি: ${
          errData.error || "Supabase Env চেক করুন"
        }`
      );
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
    const updatedList = products.map((item) =>
      item.id === p.id ? updated : item
    );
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

    const res = await fetch(
      `/api/products?id=${encodeURIComponent(p.id)}&sku=${encodeURIComponent(
        p.sku
      )}`,
      { method: "DELETE", cache: "no-store" }
    ).catch(() => null);

    const updatedList = products.filter((item) => item.id !== p.id);
    setProducts(updatedList);
    syncPublishedCache(updatedList);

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
              ● Public Items: {publicCount} / {products.length}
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
              Public / Total Products
            </span>
            <div className="mt-1 text-2xl font-bold text-[#203746]">
              {publicCount} / {products.length}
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

              <label className="flex items-center gap-2 text-xs font-semibold pt-1">
                <input
                  type="checkbox"
                  checked={pActive}
                  onChange={(e) => setPActive(e.target.checked)}
                />
                কাস্টমার ওয়েবসাইটে পাবলিক / দৃশ্যমান (Public) করুন
              </label>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#203746] hover:bg-[#162733] text-white text-xs font-semibold transition cursor-pointer"
                >
                  {editingProductId ? "Save Changes" : "Publish Product"}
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
                সকল প্রোডাক্ট ({products.length}) · পাবলিক: {publicCount}
              </h2>
              {products.length === 0 ? (
                <p className="text-sm text-[#72858D] py-8 text-center">
                  কোনো প্রোডাক্ট নেই। বাম পাশ থেকে নতুন প্রোডাক্ট যোগ করুন।
                </p>
              ) : (
                <div className="space-y-3">
                  {products.map((p) => (
                    <div
                      key={p.id}
                      className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                        p.active
                          ? "bg-[#FAFDFB] border-[#E6ECE9]"
                          : "bg-gray-50 border-gray-200 opacity-70"
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        {p.image_urls?.[0] ? (
                          <img
                            src={withCacheBust(p.image_urls[0], mediaVersion)}
                            alt={p.name}
                            className="w-16 h-16 object-cover rounded-xl border border-[#E2E9E5]"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl border border-[#E2E9E5] bg-[#EEF2F0] flex items-center justify-center text-[10px] text-[#72858D]">
                            No Img
                          </div>
                        )}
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
                              {p.active ? "Public" : "Hidden"}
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
              )}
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
                  Hero Banner পাবলিক করুন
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
                  Offer Banner পাবলিক করুন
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
