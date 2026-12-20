import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function sanitizeFilterValue(val: unknown): string {
  return String(val ?? "")
    .trim()
    .replace(/[,()"']/g, "");
}

function normalizePhoneDigits(raw: unknown): string {
  return String(raw ?? "").replace(/[^0-9]/g, "");
}

function toValidUuidOrNull(raw: unknown): string | null {
  const val = sanitizeFilterValue(raw);
  return UUID_REGEX.test(val) ? val : null;
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getAdminSupabase();
    if (!supabase) {
      return NextResponse.json({ orders: [] });
    }

    const { searchParams } = new URL(req.url);
    const orderNumber = sanitizeFilterValue(searchParams.get("order_number"));
    const trackingCode = sanitizeFilterValue(searchParams.get("tracking_code"));
    const email = sanitizeFilterValue(searchParams.get("email")).toLowerCase();
    const customerId = toValidUuidOrNull(searchParams.get("customer_id"));
    const phoneDigits = normalizePhoneDigits(searchParams.get("phone"));

    let query = supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (orderNumber) {
      query = query.eq("order_number", orderNumber);
    } else if (trackingCode) {
      query = query.eq("tracking_code", trackingCode);
    } else if (customerId) {
      query = query.eq("customer_id", customerId);
    } else if (email) {
      query = query.ilike("customer_email", email);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    let rows = data || [];
    if (phoneDigits) {
      rows = rows.filter(
        (row: Record<string, unknown>) =>
          normalizePhoneDigits(row.phone) === phoneDigits
      );
    }

    return NextResponse.json({ orders: rows });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load orders" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const supabase = getAdminSupabase();

    const candidateCustomerId = toValidUuidOrNull(body?.customer_id);
    const customerEmail = sanitizeFilterValue(body?.customer_email).toLowerCase();
    const rawPhone = sanitizeFilterValue(body?.phone);
    const phoneDigits = normalizePhoneDigits(rawPhone);

    let verifiedCustomerId: string | null = null;

    if (supabase) {
      const filters: string[] = [];
      if (candidateCustomerId) filters.push(`id.eq.${candidateCustomerId}`);
      if (customerEmail) filters.push(`email.eq.${customerEmail}`);
      if (rawPhone) filters.push(`phone.eq.${rawPhone}`);
      if (phoneDigits && phoneDigits !== rawPhone) {
        filters.push(`phone.eq.${phoneDigits}`);
      }

      if (filters.length > 0) {
        const { data: profiles, error: profErr } = await supabase
          .from("customer_profiles")
          .select("id, can_order")
          .or(filters.join(","))
          .limit(10);

        if (profErr) {
          return NextResponse.json(
            { error: `Permission check failed: ${profErr.message}` },
            { status: 500 }
          );
        }

        const isBlocked = (profiles || []).some((p) => p.can_order === false);
        if (isBlocked) {
          return NextResponse.json(
            {
              error:
                "এই কাস্টমারের অ্যাকাউন্ট থেকে অর্ডার করার অনুমতি বন্ধ করা হয়েছে।",
            },
            { status: 403 }
          );
        }

        if (candidateCustomerId) {
          const matched = (profiles || []).find(
            (p) => p.id === candidateCustomerId
          );
          if (matched?.id) {
            verifiedCustomerId = matched.id;
          }
        }
      }
    }

    const items = Array.isArray(body?.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: "অর্ডারে অন্তত একটি প্রোডাক্ট থাকতে হবে।" },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const orderNumber = `IBRO-${Date.now().toString().slice(-6)}`;
    const orderRecord = {
      order_number: orderNumber,
      customer_id: verifiedCustomerId,
      customer_name: String(body?.customer_name || "").trim(),
      customer_email: customerEmail,
      phone: rawPhone,
      delivery_address: String(body?.delivery_address || "").trim(),
      items,
      subtotal: Number(body?.subtotal || 0),
      delivery_fee: Number(body?.delivery_fee || 0),
      advance_amount: Number(body?.advance_amount || 0),
      total: Number(body?.total || 0),
      payment_method: String(body?.payment_method || "bKash"),
      sender_number: String(body?.sender_number || "").trim(),
      transaction_id: String(body?.transaction_id || "").trim().toUpperCase(),
      order_status: "Order Placed",
      hub_status: "Order Placed",
      tracking_code: null,
      courier_name: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (supabase) {
      let { data: inserted, error: insErr } = await supabase
        .from("orders")
        .insert(orderRecord)
        .select()
        .single();

      // Foreign key mismatch (23503) হলে customer_id null করে একবার retry
      if (insErr && insErr.code === "23503" && orderRecord.customer_id) {
        const retry = await supabase
          .from("orders")
          .insert({ ...orderRecord, customer_id: null })
          .select()
          .single();
        inserted = retry.data;
        insErr = retry.error;
      }

      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, order: inserted }, { status: 201 });
    }

    return NextResponse.json({ ok: true, order: orderRecord }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Order API failed" },
      { status: 500 }
    );
  }
}
