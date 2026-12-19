import type { MetadataRoute } from "next";
import { getSupabaseAdmin, getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://ibrofashion.com";
  const db = getSupabaseAdmin() || getSupabaseClient();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
  ];

  if (!db) return staticRoutes;

  const { data: products } = await db
    .from("products")
    .select("slug, id, updated_at")
    .eq("active", true);

  const productRoutes: MetadataRoute.Sitemap = (products || []).map((p: any) => ({
    url: `${baseUrl}/product/${p.slug || p.id}`,
    lastModified: p.updated_at ? new Date(p.updated_at) : new Date(),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...productRoutes];
}
