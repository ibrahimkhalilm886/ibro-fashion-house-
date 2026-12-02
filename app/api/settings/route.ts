import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ settings: null }, { headers: NO_STORE_HEADERS });
  }

  const { data } = await supabase
    .from("store_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (!data) {
    return NextResponse.json({ settings: null }, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    {
      settings: {
        siteName: data.site_name,
        siteSubName: data.site_sub_name,
        tagline: data.tagline,
        heroBadge: data.hero_badge,
        heroTitleLine1: data.hero_title_line1,
        heroTitleItalic: data.hero_title_italic,
        heroDescription: data.hero_description,
        heroBannerUrl: data.hero_banner_url,
        heroMediaType: data.hero_media_type ?? "image",
        showHeroBanner: data.show_hero_banner ?? true,
        showDiscountBanner: data.show_discount_banner ?? true,
        discountMediaType: data.discount_media_type ?? "image",
        discountBannerUrl: data.discount_banner_url ?? "",
        discountBannerSubtitle: data.discount_banner_subtitle ?? "SPECIAL OFFER",
        discountBannerTitle: data.discount_banner_title ?? "Up to 50% Off",
        discountBannerDescription: data.discount_banner_description ?? "",
        logoUrl: data.logo_url,
        fontFamily: data.font_family,
        primaryColor: data.primary_color,
        accentBgColor: data.accent_bg_color,
        pageBgColor: data.page_bg_color,
        whatsappNumber: data.whatsapp_number,
        bkashNumber: data.bkash_number,
        nagadNumber: data.nagad_number,
        rocketNumber: data.rocket_number,
        advancePaymentAmount: Number(data.advance_payment_amount),
        advancePaymentNote: data.advance_payment_note,
        deliveryFeeInsideDhaka: Number(data.delivery_fee_inside_dhaka),
        deliveryFeeOutsideDhaka: Number(data.delivery_fee_outside_dhaka),
        showTrustBar: data.show_trust_bar,
        showStorySection: data.show_story_section,
        storyBadge: data.story_badge,
        storyTitleLine1: data.story_title_line1,
        storyTitleItalic: data.story_title_italic,
        storyDescription: data.story_description,
        footerTagline: data.footer_tagline,
        googleDriveConnected: data.google_drive_connected,
        googleDriveEmail: data.google_drive_email,
        googleDriveFolderId: data.google_drive_folder_id,
        dailyBackupEnabled: data.daily_backup_enabled,
        lastBackupAt: data.last_backup_at,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (body.action === "verify_admin") {
      if (body.email === env.adminEmail && body.password === env.adminPassword) {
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

    if (body.action === "save_settings" && body.settings) {
      const s = body.settings;
      const supabase = getSupabaseAdmin();
      if (supabase) {
        const basePayload: Record<string, unknown> = {
          id: 1,
          site_name: s.siteName,
          site_sub_name: s.siteSubName,
          tagline: s.tagline,
          hero_badge: s.heroBadge,
          hero_title_line1: s.heroTitleLine1,
          hero_title_italic: s.heroTitleItalic,
          hero_description: s.heroDescription,
          hero_banner_url: s.heroBannerUrl,
          logo_url: s.logoUrl,
          font_family: s.fontFamily,
          primary_color: s.primaryColor,
          accent_bg_color: s.accentBgColor,
          page_bg_color: s.pageBgColor,
          whatsapp_number: s.whatsappNumber,
          bkash_number: s.bkashNumber,
          nagad_number: s.nagadNumber,
          rocket_number: s.rocketNumber,
          advance_payment_amount: s.advancePaymentAmount,
          advance_payment_note: s.advancePaymentNote,
          delivery_fee_inside_dhaka: s.deliveryFeeInsideDhaka,
          delivery_fee_outside_dhaka: s.deliveryFeeOutsideDhaka,
          show_trust_bar: s.showTrustBar,
          show_story_section: s.showStorySection,
          story_badge: s.storyBadge,
          story_title_line1: s.storyTitleLine1,
          story_title_italic: s.storyTitleItalic,
          story_description: s.storyDescription,
          footer_tagline: s.footerTagline,
          daily_backup_enabled: s.dailyBackupEnabled,
          updated_at: new Date().toISOString(),
        };

        const extendedPayload = {
          ...basePayload,
          hero_media_type: s.heroMediaType ?? "image",
          show_hero_banner: s.showHeroBanner ?? true,
          show_discount_banner: s.showDiscountBanner ?? true,
          discount_media_type: s.discountMediaType ?? "image",
          discount_banner_url: s.discountBannerUrl ?? "",
          discount_banner_subtitle: s.discountBannerSubtitle ?? "SPECIAL OFFER",
          discount_banner_title: s.discountBannerTitle ?? "Up to 50% Off",
          discount_banner_description: s.discountBannerDescription ?? "",
        };

        const { error } = await supabase
          .from("store_settings")
          .upsert(extendedPayload);

        // If extra banner columns haven't been added to SQL yet, fall back cleanly to basePayload
        if (error) {
          await supabase.from("store_settings").upsert(basePayload);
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
