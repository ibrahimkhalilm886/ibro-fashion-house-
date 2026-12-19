"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ProductItem } from "@/lib/defaultData";
import { getSupabaseClient } from "@/lib/supabase";

interface ReviewRow {
  id: string;
  rating: number;
  comment: string;
  created_at: string;
  customer_name: string;
}

export default function ProductDetailsClient({ product }: { product: ProductItem }) {
  const router = useRouter();
  const images = product.image_urls?.length ? product.image_urls : [];
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState(product.sizes?.[0] || "M");
  const [selectedColor, setSelectedColor] = useState(product.colors?.[0] || "Default");
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    supabase
      .from("product_reviews")
      .select("id, rating, comment, created_at, customer_profiles(full_name)")
      .eq("product_id", product.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (!Array.isArray(data)) return;
        setReviews(
          data.map((r: any) => ({
            id: r.id,
            rating: Number(r.rating || 5),
            comment: r.comment || "",
            created_at: r.created_at,
            customer_name: r.customer_profiles?.full_name || "Customer",
          }))
        );
      });
  }, [product.id]);

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("");
    const rawUser = localStorage.getItem("ibro_active_customer");
    const user = rawUser ? JSON.parse(rawUser) : null;
    if (!user?.id) {
      setStatus("রিভিউ দিতে আগে Customer Profile-এ লগইন করুন।");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const id = crypto.randomUUID ? crypto.randomUUID() : `rev-${Date.now()}`;
    const { error } = await supabase.from("product_reviews").insert({
      id,
      product_id: product.id,
      customer_id: user.id,
      rating,
      comment: comment.trim(),
    });
    if (error) {
      setStatus(error.message);
      return;
    }
    setReviews((prev) => [
      { id, rating, comment: comment.trim(), created_at: new Date().toISOString(), customer_name: user.full_name || "Customer" },
      ...prev,
    ]);
    setComment("");
    setStatus("রিভিউ যুক্ত হয়েছে।");
  };

  return (
    <main className="min-h-screen bg-[#FCF9F7] text-[#26211F] px-4 md:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-4">
          <button type="button" onClick={handleBack} className="px-4 py-2 rounded-full bg-white border border-[#DFD1C7] text-xs font-semibold cursor-pointer">
            ← Back
          </button>
          <div className="flex items-center gap-3">
            <Link href="/" className="text-xs font-medium text-[#594E48]">Storefront</Link>
            <button type="button" onClick={() => router.push("/")} aria-label="Close product page" className="w-9 h-9 rounded-full bg-white border border-[#DFD1C7] text-sm font-bold cursor-pointer">
              ✕
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-3">
            <div className="aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-[#EFE6DF]">
              {images[activeIdx] && (
                <img
                  src={images[activeIdx]}
                  alt={product.name}
                  onClick={() => setLightboxOpen(true)}
                  className="w-full h-full object-cover cursor-zoom-in"
                />
              )}
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto">
                {images.map((src, idx) => (
                  <button type="button" key={src + idx} onClick={() => setActiveIdx(idx)} className={`w-16 h-20 rounded-xl overflow-hidden border cursor-pointer ${activeIdx === idx ? "border-[#26211F]" : "border-[#EFE6DF]"}`}>
                    <img src={src} alt={`${product.name} ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#EFE6DF] p-6 space-y-4">
            <p className="text-xs text-[#7E7068]">SKU: {product.sku} · {product.gender} / {product.category}</p>
            <h1 className="font-serif text-3xl">{product.name}</h1>
            <div className="text-2xl font-bold">৳{Number(product.price).toLocaleString("en-BD")}</div>
            <p className="text-sm text-[#4B413C] leading-relaxed">{product.description}</p>

            <div className="flex flex-wrap gap-2">
              {(product.sizes || ["M"]).map((sz) => (
                <button type="button" key={sz} onClick={() => setSelectedSize(sz)} className={`px-3 py-1 rounded-lg text-xs border cursor-pointer ${selectedSize === sz ? "bg-[#26211F] text-white" : "bg-[#FAF6F3]"}`}>
                  {sz}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {(product.colors || ["Default"]).map((col) => (
                <button type="button" key={col} onClick={() => setSelectedColor(col)} className={`px-3 py-1 rounded-lg text-xs border cursor-pointer ${selectedColor === col ? "bg-[#9E6B6B] text-white" : "bg-[#FAF6F3]"}`}>
                  {col}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#594E48]">Selected: {selectedSize} · {selectedColor} · Stock: {product.stock}</p>
          </div>
        </div>

        <section className="bg-white rounded-2xl border border-[#EFE6DF] p-6 space-y-4">
          <h2 className="font-serif text-2xl">Customer Reviews ({reviews.length})</h2>
          <form onSubmit={handleReviewSubmit} className="space-y-3 max-w-xl">
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button type="button" key={n} onClick={() => setRating(n)} className={`px-3 py-1 rounded border text-xs cursor-pointer ${rating >= n ? "bg-[#FDF3E2] border-[#E7C27D]" : "bg-white"}`}>
                  {n} ★
                </button>
              ))}
            </div>
            <textarea rows={3} required value={comment} onChange={(e) => setComment(e.target.value)} placeholder="আপনার মতামত লিখুন..." className="w-full p-3 rounded-xl border border-[#DFD1C7] text-sm" />
            {status && <p className="text-xs font-medium text-[#9E6B6B]">{status}</p>}
            <button type="submit" className="px-5 py-2 rounded-full bg-[#26211F] text-white text-xs font-semibold cursor-pointer">
              Submit Review
            </button>
          </form>

          <div className="space-y-3 pt-2">
            {reviews.map((rev) => (
              <div key={rev.id} className="p-4 rounded-xl bg-[#FCF9F7] border border-[#EFE6DF] text-xs space-y-1">
                <div className="flex justify-between">
                  <strong>{rev.customer_name}</strong>
                  <span className="text-amber-600 font-bold">{"★".repeat(rev.rating)} ({rev.rating}/5)</span>
                </div>
                <p className="text-sm text-[#3A322E]">{rev.comment}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {lightboxOpen && images[activeIdx] && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setLightboxOpen(false)}>
          <img src={images[activeIdx]} alt={product.name} className="max-h-[90vh] max-w-[90vw] rounded-xl object-contain" />
        </div>
      )}
    </main>
  );
}
