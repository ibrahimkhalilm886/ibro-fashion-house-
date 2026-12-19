import { NextResponse } from "next/server";
import { getSupabaseAdmin, getSupabaseClient } from "@/lib/supabase";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const query = String(body?.query || "").trim();
    if (!query || query.length < 2) {
      return NextResponse.json({ ok: false, skipped: true });
    }

    const db = getSupabaseAdmin() || getSupabaseClient();
    if (!db) {
      return NextResponse.json({ ok: false, error: "Supabase not configured" });
    }

    const referrer = req.headers.get("referer") || "";
    const { error } = await db.from("search_logs").insert({
      query,
      referrer,
      created_at: new Date().toISOString(),
    });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message }, { status: 500 });
  }
}

export async function GET() {
  const db = getSupabaseAdmin() || getSupabaseClient();
  if (!db) {
    return NextResponse.json({ logs: [] });
  }
  const { data, error } = await db
    .from("search_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ logs: [], error: error.message }, { status: 500 });
  }
  return NextResponse.json({ logs: data || [] });
}
