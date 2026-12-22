import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

const LOCKED_THEME = {
  fontFamily: "DM Sans + Playfair Display",
  primaryColor: "#203746",
  accentBgColor: "#dcebf0",
  pageBgColor: "#fbfcfa",
} as const;

const DEFAULT_SOCIAL_LINKS = {
  facebook: "https://facebook.com",
  instagram: "https://instagram.com",
  tiktok: "https://tiktok.com",
  youtube: "https://youtube.com",
  whatsapp: "https://wa.me/8801700000000",
};

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ settings: null }, { headers: NO_STORE_HEADERS });
  }

  const { data, error } = await supabase
    .from("store_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ settings: null }, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    {
      settings: {
        siteName: data.site_name ?? "IBRO",
        siteSubName: data.site_sub_name ?? "FASHION HOUSE",
        tagline: data.tagline ?? "Modern fashion for everyday confidence.",
        heroBadge: data.hero_badge ?? "THE NEW SEASON EDIT",
        heroTitleLine1: data.hero_title_line1 ?? "Style that feels",
        heroTitleItalic: data.hero_title_italic ?? "like you.",
        heroDescription:
          data.hero_description ??
          "Thoughtful essentials. Modern silhouettes. Confidence in every detail.",
        heroBannerUrl: data.hero_banner_url ?? "",
        heroMediaType: data.hero_media_type ?? "image",
        showHeroBanner: data.show_hero_banner ?? true,
        showDiscountBanner: data.show_discount_banner ?? true,
        discountMediaType: data.discount_media_type ?? "image",
        discountBannerUrl: data.discount_banner_url ?? "",
        discountBannerSubtitle: data.discount_banner_subtitle ?? "SPECIAL OFFER",
        discountBannerTitle: data.discount_banner_title ?? "Up to 50% Off",
        discountBannerDescription: data.discount_banner_description ?? "",
        banners: Array.isArray(data.banners) ? data.banners : [],
        logoUrl: data.logo_url ?? "",
        footerLogoUrl: data.footer_logo_url ?? data.logo_url ?? "",
        aboutText:
          data.about_text ??
          "IBRO Fashion House is a premium fashion brand in Bangladesh, dedicated to bringing you the latest trends with quality and elegance.",
        socialLinks: {
          ...DEFAULT_SOCIAL_LINKS,
          ...(typeof data.social_links === "object" && data.social_links
            ? data.social_links
            : {}),
        },
        fontFamily: LOCKED_THEME.fontFamily,
        primaryColor: LOCKED_THEME.primaryColor,
        accentBgColor: LOCKED_THEME.accentBgColor,
        pageBgColor: LOCKED_THEME.pageBgColor,
        whatsappNumber: data.whatsapp_number ?? "8801700000000",
        bkashNumber: data.bkash_number ?? "",
        nagadNumber: data.nagad_number ?? "",
        rocketNumber: data.rocket_number ?? "",
        advancePaymentAmount: Number(data.advance_payment_amount ?? 150),
        advancePaymentNote: data.advance_payment_note ?? "",
        deliveryFeeInsideDhaka: Number(data.delivery_fee_inside_dhaka ?? 70),
        deliveryFeeOutsideDhaka: Number(data.delivery_fee_outside_dhaka ?? 120),
        showTrustBar: data.show_trust_bar ?? true,
        showStorySection: data.show_story_section ?? true,
        storyBadge: data.story_badge ?? "THE IBRO WAY",
        storyTitleLine1: data.story_title_line1 ?? "Less noise.",
        storyTitleItalic: data.story_title_italic ?? "More meaning.",
        storyDescription: data.story_description ?? "",
        footerTagline:
          data.footer_tagline ?? "Wear your confidence. Everyday, your way.",
        googleDriveConnected: Boolean(data.google_drive_connected),
        googleDriveEmail: data.google_drive_email ?? "",
        googleDriveFolderId: data.google_drive_folder_id ?? "",
        dailyBackupEnabled: Boolean(data.daily_backup_enabled),
        lastBackupAt: data.last_backup_at ?? null,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      email?: string;
      password?: string;
      settings?: Record<string, any>;
    };

    if (body.action === "verify_admin") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const expectedEmail = String(env.adminEmail || "").trim().toLowerCase();
      const expectedPassword = String(env.adminPassword || "");

      if (
        expectedEmail &&
        expectedPassword &&
        email === expectedEmail &&
        password === expectedPassword
      ) {
        return NextResponse.json(
          { authenticated: true },
          { headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          authenticated: false,
          error:
            "ভুল ইমেইল বা পাসওয়ার্ড। অনুমোদিত Admin ছাড়া প্রবেশ নিষিদ্ধ।",
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const shouldSaveSettings =
      (body.action === "save_settings" || !body.action) &&
      body.settings &&
      typeof body.settings === "object";

    if (shouldSaveSettings) {
      const s = body.settings!;
      const supabase = getSupabaseAdmin();

      if (supabase) {
        const basePayload: Record<string, unknown> = {
          id: 1,
          site_name: s.siteName ?? "IBRO",
          site_sub_name: s.siteSubName ?? "FASHION HOUSE",
          tagline: s.tagline ?? "",
          hero_badge: s.heroBadge ?? "",
          hero_title_line1: s.heroTitleLine1 ?? "",
          hero_title_italic: s.heroTitleItalic ?? "",
          hero_description: s.heroDescription ?? "",
          hero_banner_url: s.heroBannerUrl ?? "",
          logo_url: s.logoUrl ?? "",
          font_family: LOCKED_THEME.fontFamily,
          primary_color: LOCKED_THEME.primaryColor,
          accent_bg_color: LOCKED_THEME.accentBgColor,
          page_bg_color: LOCKED_THEME.pageBgColor,
          whatsapp_number: s.whatsappNumber ?? "",
          bkash_number: s.bkashNumber ?? "",
          nagad_number: s.nagadNumber ?? "",
          rocket_number: s.rocketNumber ?? "",
          advance_payment_amount: Number(s.advancePaymentAmount ?? 150),
          advance_payment_note: s.advancePaymentNote ?? "",
          delivery_fee_inside_dhaka: Number(s.deliveryFeeInsideDhaka ?? 70),
          delivery_fee_outside_dhaka: Number(s.deliveryFeeOutsideDhaka ?? 120),
          show_trust_bar: s.showTrustBar ?? true,
          show_story_section: s.showStorySection ?? true,
          story_badge: s.storyBadge ?? "",
          story_title_line1: s.storyTitleLine1 ?? "",
          story_title_italic: s.storyTitleItalic ?? "",
          story_description: s.storyDescription ?? "",
          footer_tagline: s.footerTagline ?? "",
          daily_backup_enabled: Boolean(s.dailyBackupEnabled),
          updated_at: new Date().toISOString(),
        };

        const extendedPayload: Record<string, unknown> = {
          ...basePayload,
          footer_logo_url: s.footerLogoUrl ?? s.logoUrl ?? "",
          about_text: s.aboutText ?? "",
          social_links: s.socialLinks ?? DEFAULT_SOCIAL_LINKS,
          banners: Array.isArray(s.banners) ? s.banners : [],
          hero_media_type: s.heroMediaType ?? "image",
          show_hero_banner: s.showHeroBanner ?? true,
          show_discount_banner: s.showDiscountBanner ?? true,
          discount_media_type: s.discountMediaType ?? "image",
          discount_banner_url: s.discountBannerUrl ?? "",
          discount_banner_subtitle: s.discountBannerSubtitle ?? "SPECIAL OFFER",
          discount_banner_title: s.discountBannerTitle ?? "Up to 50% Off",
          discount_banner_description: s.discountBannerDescription ?? "",
        };

        const { error: extError } = await supabase
          .from("store_settings")
          .upsert(extendedPayload);

        if (extError) {
          const { error: baseError } = await supabase
            .from("store_settings")
            .upsert(basePayload);
          if (baseError) {
            return NextResponse.json(
              { saved: false, error: baseError.message },
              { status: 500, headers: NO_STORE_HEADERS }
            );
          }
        }
      }

      return NextResponse.json({ saved: true }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      { error: "Unsupported action" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
