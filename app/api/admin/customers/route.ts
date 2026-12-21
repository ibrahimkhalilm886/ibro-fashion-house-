import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function requireAdmin(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return null;

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;

  const role = data.user.app_metadata?.role;
  if (role === "admin" || role === "super_admin") return data.user;
  return null;
}

export async function GET(req: NextRequest) {
  const caller = await requireAdmin(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: customers, error } = await admin
    .from("customer_profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: logs } = await admin
    .from("customer_login_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  return NextResponse.json({ customers: customers || [], login_logs: logs || [] });
}

export async function PATCH(req: NextRequest) {
  const caller = await requireAdmin(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const id = String(body.id || "");
  if (!id) {
    return NextResponse.json({ error: "Customer id আবশ্যক।" }, { status: 400 });
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.full_name === "string") patch.full_name = body.full_name.trim();
  if (typeof body.phone === "string") patch.phone = body.phone.trim();
  if (typeof body.whatsapp_number === "string") patch.whatsapp_number = body.whatsapp_number.trim();
  if (typeof body.email_verified === "boolean") patch.email_verified = body.email_verified;
  if (typeof body.whatsapp_verified === "boolean") patch.whatsapp_verified = body.whatsapp_verified;
  if (
    body.account_status === "pending" ||
    body.account_status === "active" ||
    body.account_status === "suspended"
  ) {
    patch.account_status = body.account_status;
  }

  const { data, error } = await admin
    .from("customer_profiles")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ customer: data });
}
