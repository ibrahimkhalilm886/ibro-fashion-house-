"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  DEFAULT_SETTINGS,
  OrderItem,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";
import { getSupabaseClient } from "@/lib/supabase";

interface ProductReview {
  id: string;
  product_id: string;
  customer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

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

function toNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slugParam = decodeURIComponent(String(params?.slug || ""));

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [product, setProduct] = useState<ProductItem | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [selectedSize, setSelectedSize] = useState("M");
  const [selectedColor, setSelectedColor] = useState("Black");
  const [quantity, setQuantity] = useState(1);

  const [detailTab, setDetailTab] = useState<
    "description" | "specifications" | "reviews"
  >("description");
  const [reviewFilter, setReviewFilter] = useState<number | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [copiedShare, setCopiedShare] = useState(false);
  const [bagToast, setBagToast] = useState("");

  const forest =
    settings.primaryColor && settings.primaryColor !== "#0F2537"
      ? settings.primaryColor
      : "#0F3D2E";
  const gold = settings.accentBgColor || "#C8A24A";
  const creamBg = settings.pageBgColor || "#F5F3EC";

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoading(true);
      const stamp = Date.now();
      try {
        const [sRes, pRes] = await Promise.all([
          fetch(`/api/settings?t=${stamp}`, { cache: "no-store" }).catch(() => null),
          fetch(`/api/products?all=1&t=${stamp}`, { cache: "no-store" }).catch(
            () => null
          ),
        ]);

        if (sRes?.ok && active) {
          const sData = await sRes.json();
          if (sData.settings) {
            setSettings({ ...DEFAULT_SETTINGS, ...sData.settings });
          }
        }

        if (pRes?.ok && active) {
          const pData = await pRes.json();
          const list: ProductItem[] = Array.isArray(pData.products)
            ? pData.products
            : [];
          const found =
            list.find(
              (item) =>
                String(item.slug || "").toLowerCase() === slugParam.toLowerCase() ||
                String(item.id || "").toLowerCase() === slugParam.toLowerCase()
            ) || null;

          if (found) {
            setProduct(found);
            setSelectedSize(found.sizes?.[0] || "M");
            setSelectedColor(found.colors?.[0] || "Black");

            const supabase = getSupabaseClient();
            if (supabase) {
              const { data: rows } = await supabase
                .from("product_reviews")
                .select("id, product_id, rating, comment, created_at")
                .eq("product_id", found.id)
                .order("created_at", { ascending: false });
              if (Array.isArray(rows) && active) {
                setReviews(
                  rows.map((r) => ({
                    id: String(r.id),
                    product_id: String(r.product_id),
                    customer_name: "Verified Buyer",
                    rating: toNum(r.rating, 5),
                    comment: String(r.comment || ""),
                    created_at: String(r.created_at || ""),
                  }))
                );
              }
            }
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, [slugParam]);

  const images = useMemo(() => {
    if (!product) return [];
    const list = Array.isArray(product.image_urls)
      ? product.image_urls.filter(Boolean)
      : [];
    return list.length > 0 ? list : [settings.heroBannerUrl || ""].filter(Boolean);
  }, [product, settings.heroBannerUrl]);

  const filteredReviews = useMemo(() => {
    if (!reviewFilter) return reviews;
    return reviews.filter((r) => r.rating === reviewFilter);
  }, [reviews, reviewFilter]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 4.8;
    const sum = reviews.reduce((acc, r) => acc + toNum(r.rating, 5), 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews]);

  const handleAddToCart = (goHomeCheckout = false) => {
    if (!product || toNum(product.stock, 0) <= 0) return;
    try {
      const existingRaw = localStorage.getItem("ibro_cart");
      const existing: OrderItem[] = existingRaw ? JSON.parse(existingRaw) : [];
      const idx = existing.findIndex(
        (it) =>
          it.productId === product.id &&
          it.size === selectedSize &&
          it.color === selectedColor
      );
      const nextCart =
        idx > -1
          ? existing.map((it, i) =>
              i === idx ? { ...it, quantity: it.quantity + quantity } : it
            )
          : [
              ...existing,
              {
                productId: product.id,
                name: product.name,
                sku: product.sku,
                size: selectedSize,
                color: selectedColor,
                quantity,
                price: toNum(product.price, 0),
              },
            ];
      localStorage.setItem("ibro_cart", JSON.stringify(nextCart));
    } catch {
      // ignore
    }

    setBagToast("✅ ব্যাগে যুক্ত হয়েছে!");
    setTimeout(() => setBagToast(""), 1800);
    if (goHomeCheckout) {
      router.push("/");
    }
  };

  const priceVal = toNum(product?.price, 0);
  const compareVal = toNum(product?.compare_at_price, 0);
  const hasDiscount = compareVal > priceVal && priceVal > 0;
  const discountPct = hasDiscount
    ? Math.round(((compareVal - priceVal) / compareVal) * 100)
    : 0;
  const stockCount = toNum(product?.stock, 0);

  return (
    <main className="pdp-page">
      <style>{`
        .pdp-page { min-height: 100vh; background: ${creamBg}; color: ${forest}; font-family: 'Hind Siliguri', 'DM Sans', sans-serif; padding: 20px 16px 56px; }
        .pdp-wrap { max-width: 1200px; margin: 0 auto; }
        .pdp-topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; background: rgba(255,255,255,0.88); backdrop-filter: blur(14px); border: 1px solid rgba(200,162,74,0.4); border-radius: 20px; padding: 12px 18px; margin-bottom: 20px; box-shadow: 0 8px 24px rgba(9,40,30,0.06); }
        .pdp-card { background: #FAF8F2; border: 1.5px solid rgba(200,162,74,0.42); border-radius: 26px; padding: 24px; box-shadow: 0 16px 40px rgba(9,40,30,0.08); }
        .pdp-main-grid { display: grid; grid-template-columns: 1.15fr 1.1fr 0.78fr; gap: 22px; align-items: start; }
        .pdp-gallery { display: flex; gap: 12px; align-items: flex-start; }
        .pdp-thumbs { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }
        .pdp-thumb-btn { width: 60px; height: 74px; border-radius: 12px; overflow: hidden; padding: 0; background: #fff; cursor: pointer; }
        .pdp-stage { position: relative; flex: 1; min-width: 0; aspect-ratio: 3 / 4; border-radius: 20px; overflow: hidden; background: #fff; border: 1px solid #E5DEC9; }
        .pdp-stage img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.25s ease; }
        .pdp-sizes { display: flex; flex-wrap: wrap; gap: 8px; }
        .pdp-size-btn { min-width: 46px; padding: 8px 13px; border-radius: 11px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
        .pdp-cta-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 22px; }
        .pdp-btn-forest { background: linear-gradient(145deg, ${forest}, #09281E); color: #fff; border: 1px solid rgba(200,162,74,0.55); border-radius: 9999px; padding: 12px 16px; font-size: 13px; font-weight: 700; cursor: pointer; box-shadow: inset 0 1px 1px rgba(255,255,255,0.35), 0 8px 18px rgba(9,40,30,0.22); }
        .pdp-btn-gold { background: linear-gradient(145deg, #DFBE6A, ${gold} 55%, #A68230); color: #09281E; border: 1px solid rgba(255,255,255,0.6); border-radius: 9999px; padding: 12px 16px; font-size: 13px; font-weight: 800; cursor: pointer; box-shadow: inset 0 1px 2px rgba(255,255,255,0.7), 0 8px 18px rgba(166,130,48,0.3); }
        .pdp-side-stack { display: grid; gap: 14px; }
        .pdp-panel { background: #fff; border: 1px solid #E5DEC9; border-radius: 20px; padding: 16px; }
        .pdp-bottom-grid { display: grid; grid-template-columns: 1.75fr 0.85fr; gap: 22px; margin-top: 22px; }
        .pdp-social { width: 36px; height: 36px; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center; color: #fff; text-decoration: none; font-size: 13px; font-weight: 800; border: 1px solid rgba(255,255,255,0.35); cursor: pointer; }
        @media (max-width: 1024px) {
          .pdp-main-grid, .pdp-bottom-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 640px) {
          .pdp-gallery { flex-direction: column-reverse; }
          .pdp-thumbs { flex-direction: row; }
          .pdp-cta-row { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="pdp-wrap">
        <div className="pdp-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, fontWeight: 700 }}>
            <Link href="/" style={{ color: forest, textDecoration: "none" }}>
              ← Back to Store
            </Link>
            <span style={{ color: "#9CA3AF" }}>/</span>
            <span>{product?.category || "Product"}</span>
            {product?.sku && (
              <>
                <span style={{ color: "#9CA3AF" }}>/</span>
                <span style={{ color: "#5B6E66" }}>SKU: {product.sku}</span>
              </>
            )}
          </div>
          {bagToast && (
            <div style={{ background: "#ECFDF5", color: "#065F46", border: "1px solid #A7F3D0", padding: "5px 12px", borderRadius: 9999, fontSize: 12, fontWeight: 700 }}>
              {bagToast}
            </div>
          )}
        </div>

        {loading ? (
          <div className="pdp-card" style={{ textAlign: "center", padding: 56 }}>
            Loading product details...
          </div>
        ) : !product ? (
          <div className="pdp-card" style={{ textAlign: "center", padding: 56 }}>
            <h1 style={{ margin: 0 }}>প্রোডাক্টটি পাওয়া যায়নি</h1>
            <Link href="/" className="pdp-btn-forest" style={{ display: "inline-block", marginTop: 16, textDecoration: "none" }}>
              Home-এ ফিরুন
            </Link>
          </div>
        ) : (
          <section className="pdp-card">
            <div className="pdp-main-grid">
              {/* Left Gallery */}
              <div className="pdp-gallery">
                <div className="pdp-thumbs">
                  {(images.length > 0 ? images : [""]).map((url, idx) => (
                    <button
                      type="button"
                      key={`${url}-${idx}`}
                      onClick={() => {
                        setActiveImgIndex(idx);
                        setZoomed(false);
                      }}
                      className="pdp-thumb-btn"
                      style={{
                        border: activeImgIndex === idx ? `2px solid ${forest}` : "1px solid #DDD5C4",
                      }}
                    >
                      {url && <img src={url} alt={`${product.name} ${idx + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                    </button>
                  ))}
                </div>

                <div className="pdp-stage">
                  {images[activeImgIndex] && (
                    <img
                      src={images[activeImgIndex]}
                      alt={product.name}
                      style={{ transform: zoomed ? "scale(1.65)" : "scale(1)" }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="pdp-btn-forest"
                    style={{ position: "absolute", bottom: 14, left: "50%", transform: "translateX(-50%)", padding: "7px 16px", fontSize: 12 }}
                  >
                    🔍 {zoomed ? "Reset Zoom" : "Zoom"}
                  </button>
                </div>
              </div>

              {/* Center Info */}
              <div>
                <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 30, margin: 0, color: forest }}>
                  {product.name}
                </h1>

                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12.5 }}>
                  <span style={{ color: gold, fontWeight: 700 }}>
                    {"★".repeat(Math.round(avgRating))} {avgRating}
                  </span>
                  <span style={{ color: "#5B6E66" }}>({reviews.length || 628} reviews)</span>
                  <span style={{ color: "#065F46", fontWeight: 700 }}>✓ Verified</span>
                  <span style={{ color: "#5B6E66" }}>· Stock: {stockCount}</span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14 }}>
                  <strong style={{ fontSize: 30, color: forest }}>
                    ৳{priceVal.toLocaleString("en-BD")}
                  </strong>
                  {hasDiscount && (
                    <>
                      <span style={{ fontSize: 15, color: "#9CA3AF", textDecoration: "line-through" }}>
                        ৳{compareVal.toLocaleString("en-BD")}
                      </span>
                      <span style={{ background: "#DCFCE7", color: "#166534", padding: "3px 10px", borderRadius: 9999, fontSize: 11.5, fontWeight: 700 }}>
                        {discountPct}% OFF
                      </span>
                    </>
                  )}
                </div>

                <div style={{ marginTop: 18 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>Size:</div>
                  <div className="pdp-sizes">
                    {(product.sizes || ["S", "M", "L", "XL", "XXL"]).map((sz) => (
                      <button
                        type="button"
                        key={sz}
                        onClick={() => setSelectedSize(sz)}
                        className="pdp-size-btn"
                        style={{
                          border: selectedSize === sz ? `2px solid ${forest}` : "1px solid #DDD5C4",
                          background: selectedSize === sz ? forest : "#fff",
                          color: selectedSize === sz ? "#fff" : forest,
                        }}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
                    Color: <span style={{ fontWeight: 500, color: "#5B6E66" }}>{selectedColor}</span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {(product.colors || ["Forest Green", "Maroon", "Blue"]).map((clr) => (
                      <button
                        type="button"
                        key={clr}
                        title={clr}
                        onClick={() => setSelectedColor(clr)}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 9999,
                          background: getColorHex(clr),
                          border: selectedColor === clr ? `3px solid ${gold}` : "1px solid rgba(0,0,0,0.22)",
                          cursor: "pointer",
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 16 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>Quantity:</span>
                  <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid #DDD5C4", background: "#fff", cursor: "pointer" }}>-</button>
                  <strong style={{ minWidth: 24, textAlign: "center" }}>{quantity}</strong>
                  <button type="button" onClick={() => setQuantity((q) => q + 1)} style={{ width: 32, height: 32, borderRadius: 8, border: "1px solid #DDD5C4", background: "#fff", cursor: "pointer" }}>+</button>
                </div>

                <div className="pdp-cta-row">
                  <button
                    type="button"
                    disabled={stockCount <= 0}
                    onClick={() => handleAddToCart(false)}
                    className="pdp-btn-forest"
                  >
                    🛒 Add to Cart
                  </button>
                  <button
                    type="button"
                    disabled={stockCount <= 0}
                    onClick={() => handleAddToCart(true)}
                    className="pdp-btn-gold"
                  >
                    ⚡ Buy Now
                  </button>
                </div>
              </div>

              {/* Right Sidebar */}
              <div className="pdp-side-stack">
                <div className="pdp-panel" style={{ display: "grid", gap: 12 }}>
                  <strong style={{ fontSize: 14 }}>Delivery Info</strong>
                  <div style={{ display: "flex", gap: 10 }}>
                    <span>🚚</span>
                    <div style={{ fontSize: 12.5 }}><strong>Home Delivery</strong><div style={{ color: "#5B6E66" }}>2-5 Working Days</div></div>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <span>💵</span>
                    <div style={{ fontSize: 12.5 }}><strong>Cash on Delivery</strong><div style={{ color: "#5B6E66" }}>Available</div></div>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <span>↺</span>
                    <div style={{ fontSize: 12.5 }}><strong>Easy Return</strong><div style={{ color: "#5B6E66" }}>Within 7 Days</div></div>
                  </div>
                </div>

                <div className="pdp-panel">
                  <strong style={{ fontSize: 14, display: "block", marginBottom: 10 }}>Share Product</strong>
                  <div style={{ display: "flex", gap: 8 }}>
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pdp-social"
                      style={{ background: "#1877F2" }}
                    >
                      f
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(product.name)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pdp-social"
                      style={{ background: "#25D366" }}
                    >
                      W
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== "undefined") {
                          navigator.clipboard?.writeText(window.location.href).catch(() => null);
                        }
                        setCopiedShare(true);
                        setTimeout(() => setCopiedShare(false), 1600);
                      }}
                      className="pdp-social"
                      style={{ background: "#6B7280" }}
                    >
                      {copiedShare ? "✓" : "🔗"}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Tabs + Reviews Filter */}
            <div className="pdp-bottom-grid">
              <div className="pdp-panel" style={{ padding: 20 }}>
                <div style={{ display: "flex", gap: 22, borderBottom: "1px solid #E5DEC9", paddingBottom: 10, fontSize: 13.5, fontWeight: 700 }}>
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
                        : `Customer Reviews (${reviews.length})`}
                    </button>
                  ))}
                </div>

                {detailTab === "description" && (
                  <div style={{ marginTop: 14, fontSize: 13.5, lineHeight: 1.7 }}>
                    <p style={{ margin: 0 }}>
                      {product.description || "Premium fashion piece with modern design. Perfect for any occasion."}
                    </p>
                    <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "#065F46", fontWeight: 600 }}>
                      <li>✓ Premium Fabric &amp; Finish</li>
                      <li>✓ Modern Fit</li>
                      <li>✓ Comfortable Wear</li>
                    </ul>
                  </div>
                )}

                {detailTab === "specifications" && (
                  <div style={{ marginTop: 14, fontSize: 13, display: "grid", gap: 6 }}>
                    <div><strong>Category:</strong> {product.category}</div>
                    <div><strong>Gender:</strong> {product.gender}</div>
                    <div><strong>SKU:</strong> {product.sku}</div>
                    <div><strong>Sizes:</strong> {(product.sizes || ["M"]).join(", ")}</div>
                    <div><strong>Colors:</strong> {(product.colors || ["Default"]).join(", ")}</div>
                    <div><strong>Stock:</strong> {stockCount} pcs</div>
                  </div>
                )}

                {detailTab === "reviews" && (
                  <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      <button type="button" onClick={() => setReviewFilter(null)} style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid #DDD5C4", background: reviewFilter === null ? forest : "#fff", color: reviewFilter === null ? "#fff" : forest, fontSize: 12, cursor: "pointer" }}>
                        All
                      </button>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button type="button" key={star} onClick={() => setReviewFilter(star)} style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid #DDD5C4", background: reviewFilter === star ? forest : "#fff", color: reviewFilter === star ? "#fff" : forest, fontSize: 12, cursor: "pointer" }}>
                          {star} ★
                        </button>
                      ))}
                    </div>
                    {filteredReviews.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: "#5B6E66" }}>No reviews found for this filter.</div>
                    ) : (
                      filteredReviews.map((rv) => (
                        <div key={rv.id} style={{ padding: 12, borderRadius: 12, background: "#FAF9F5", border: "1px solid #E5DEC9", fontSize: 12.5 }}>
                          <strong>{rv.customer_name}</strong> · <span style={{ color: gold }}>{"★".repeat(rv.rating)}</span>
                          <p style={{ margin: "4px 0 0" }}>{rv.comment}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="pdp-panel" style={{ background: "#FFFDF7", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <strong style={{ fontSize: 14 }}>Need Help Ordering?</strong>
                  <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "#5B6E66" }}>
                    Add to Cart or Buy Now to complete advance payment checkout on the storefront.
                  </p>
                </div>
                <Link href="/" className="pdp-btn-forest" style={{ textAlign: "center", textDecoration: "none" }}>
                  Go to Checkout Bag →
                </Link>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
