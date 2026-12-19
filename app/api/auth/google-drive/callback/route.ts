import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/admin?drive_error=${encodeURIComponent(oauthError)}`, req.url)
    );
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const expectedState = req.cookies.get("ibro_gdrive_oauth_state")?.value;

  if (!code) {
    return NextResponse.redirect(
      new URL("/admin?drive_error=missing_code", req.url)
    );
  }

  if (expectedState && state !== expectedState) {
    return NextResponse.redirect(
      new URL("/admin?drive_error=invalid_state", req.url)
    );
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleRedirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.access_token) {
      return NextResponse.redirect(
        new URL("/admin?drive_error=token_exchange_failed", req.url)
      );
    }

    let email = "";
    const userRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      }
    );
    if (userRes.ok) {
      const userData = await userRes.json();
      email = userData.email || "";
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data: existing } = await supabase
        .from("store_settings")
        .select("google_drive_refresh_token")
        .eq("id", 1)
        .maybeSingle();

      const refreshTokenToSave =
        tokens.refresh_token || existing?.google_drive_refresh_token || "";

      const { error: dbError } = await supabase.from("store_settings").upsert(
        {
          id: 1,
          google_drive_connected: true,
          google_drive_email: email,
          google_drive_refresh_token: refreshTokenToSave,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (dbError) {
        return NextResponse.redirect(
          new URL("/admin?drive_error=db_save_failed", req.url)
        );
      }
    }

    const res = NextResponse.redirect(
      new URL("/admin?drive_connected=1", req.url)
    );
    res.cookies.delete("ibro_gdrive_oauth_state");
    return res;
  } catch {
    return NextResponse.redirect(
      new URL("/admin?drive_error=token_exchange_failed", req.url)
    );
  }
}
