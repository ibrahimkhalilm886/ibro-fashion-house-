import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_SETTINGS, ProductItem } from "@/lib/defaultData";
import { getSupabaseAdmin, getSupabaseClient } from "@/lib/supabase";
import ProductDetailsClient from "./ProductDetailsClient";

export const dynamic = "force-dynamic";

async function fetchProductBySlugOrId(slugOrId: string): Promise<ProductItem | null> {
  const db = getSupabaseAdmin() || getSupabaseClient();
  if (!db) return null;

  const bySlug = await db.from("products").select("*").eq("slug", slugOrId).maybeSingle();
  if (bySlug.data) return bySlug.data as ProductItem;

  const byId = await db.from("products").select("*").eq("id", slugOrId).maybeSingle();
  return (byId.data as ProductItem) || null;
}

export async function generateMetadata(
  { params }: { params: { slug: string } }
): Promise<Metadata> {
  const product = await fetchProductBySlugOrId(params.slug);
  if (!product) {
    return { title: `Product Not Found | ${DEFAULT_SETTINGS.siteName}` };
  }

  const description =
    product.description?.trim() ||
    `${product.name} (${product.sku}) - ${product.category} at ${DEFAULT_SETTINGS.siteName}.`;
  const images = product.image_urls?.length ? product.image_urls : [];

  return {
    title: `${product.name} | ${DEFAULT_SETTINGS.siteName}`,
    description,
    openGraph: {
      title: product.name,
      description,
      images,
      type: "website",
    },
  };
}

export default async function ProductDetailPage({ params }: { params: { slug: string } }) {
  const product = await fetchProductBySlugOrId(params.slug);
  if (!product || !product.active) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description || product.name,
    image: product.image_urls || [],
    offers: {
      "@type": "Offer",
      priceCurrency: "BDT",
      price: Number(product.price || 0),
      availability:
        Number(product.stock || 0) > 0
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
