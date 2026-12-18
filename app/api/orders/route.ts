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

    if (supabase) {
      const filters: string[] = [];
      if (body?.customer_id) filters.push(`id.eq.${body.customer_id}`);
      if (body?.customer_email) {
        filters.push(`email.eq.${String(body.customer_email).toLowerCase()}`);
      }
      if (body?.phone) filters.push(`phone.eq.${String(body.phone).trim()}`);

      if (filters.length > 0) {
        const { data: profile, error: profErr } = await supabase
          .from("customer_profiles")
          .select("id, can_order")
          .or(filters.join(","))
          .maybeSingle();

        if (!profErr && profile && profile.can_order === false) {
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

    const orderNumber = `IBRO-${Date.now().toString().slice(-6)}`;
    const orderRecord = {
      order_number: orderNumber,
      customer_id: body?.customer_id || null,
      customer_name: body?.customer_name || "",
      customer_email: body?.customer_email || "",
      phone: body?.phone || "",
      delivery_address: body?.delivery_address || "",
      items: body?.items || [],
      subtotal: Number(body?.subtotal || 0),
      delivery_fee: Number(body?.delivery_fee || 0),
      advance_amount: Number(body?.advance_amount || 0),
      total: Number(body?.total || 0),
      payment_method: body?.payment_method || "bKash",
      sender_number: body?.sender_number || "",
      transaction_id: body?.transaction_id || "",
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
