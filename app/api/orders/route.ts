import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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

export async function GET() {
  try {
    const supabase = getAdminSupabase();
    if (!supabase) {
      return NextResponse.json({ orders: [] });
    }

    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ orders: data || [] });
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

    const customerId = sanitizeFilterValue(body?.customer_id);
    const customerEmail = sanitizeFilterValue(body?.customer_email).toLowerCase();
    const rawPhone = sanitizeFilterValue(body?.phone);
    const phoneDigits = normalizePhoneDigits(rawPhone);

    if (supabase) {
      const filters: string[] = [];
      if (customerId) filters.push(`id.eq.${customerId}`);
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
      }
    }

    const items = Array.isArray(body?.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: "অর্ডারে অন্তত একটি প্রোডাক্ট থাকতে হবে।" },
        { status: 400 }
      );
    }

    const orderNumber = `IBRO-${Date.now().toString().slice(-6)}`;
    const orderRecord = {
      order_number: orderNumber,
      customer_id: customerId || null,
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
      created_at: new Date().toISOString(),
    };

    if (supabase) {
      const { data: inserted, error: insErr } = await supabase
        .from("orders")
        .insert(orderRecord)
        .select()
        .single();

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
