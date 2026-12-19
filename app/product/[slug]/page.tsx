import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_SETTINGS, ProductItem } from "@/lib/defaultData";
import { getSupabaseAdmin, getSupabaseClient } from "@/lib/supabase";
import ProductDetailsClient from "./ProductDetailsClient";

export const dynamic = "force-dynamic";

type PageProps = {
  params: { slug: string };
};

async function fetchProductBySlugOrId(slugOrId: string): Promise<ProductItem | null> {
  const decoded = decodeURIComponent(String(slugOrId || "")).trim();
  if (!decoded) return null;

  const db = getSupabaseAdmin() || getSupabaseClient();
  if (!db) return null;

  const bySlug = await db
    .from("products")
    .select("*")
    .eq("slug", decoded)
    .maybeSingle();

  if (bySlug.error) {
    console.error("Product slug query error:", bySlug.error.message);
  }
  if (bySlug.data) return bySlug.data as ProductItem;

  const byId = await db
    .from("products")
    .select("*")
    .eq("id", decoded)
    .maybeSingle();

  if (byId.error) {
    console.error("Product id query error:", byId.error.message);
  }
  return (byId.data as ProductItem) || null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const product = await fetchProductBySlugOrId(params.slug);
  if (!product) {
    return { title: `Product Not Found | ${DEFAULT_SETTINGS.siteName}` };
  }

  const description =
    product.description?.trim() ||
    `${product.name} (${product.sku}) - ${product.category} at ${DEFAULT_SETTINGS.siteName}.`;
  const images = Array.isArray(product.image_urls)
    ? product.image_urls.filter(Boolean)
    : [];

  return {
    title: `${product.name} | ${DEFAULT_SETTINGS.siteName}`,
    description,
    openGraph: {
      title: product.name,
      description,
      images: images.length > 0 ? images : undefined,
      type: "website",
    },
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const product = await fetchProductBySlugOrId(params.slug);
  if (!product || !product.active) notFound();

  const priceNum = Number(product.price);
  const stockNum = Number(product.stock);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description || product.name,
    image: Array.isArray(product.image_urls) ? product.image_urls : [],
    offers: {
      "@type": "Offer",
      priceCurrency: "BDT",
      price: Number.isFinite(priceNum) ? priceNum : 0,
      availability:
        Number.isFinite(stockNum) && stockNum > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ProductDetailsClient product={product} />
    </>
  );
}
