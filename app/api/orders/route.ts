import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createCustomerNotification } from "@/lib/customer-notifications";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { orders: [], source: "local" },
      { headers: NO_STORE_HEADERS }
    );
  }
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  return NextResponse.json(
    { orders: data ?? [] },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      customer_name,
      phone,
      customer_email,
      customer_id,
      delivery_address,
      items,
      subtotal,
      delivery_fee,
      advance_amount,
      total,
      payment_method,
      sender_number,
      transaction_id,
    } = body;

    if (
      !customer_name ||
      !phone ||
      !delivery_address ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return NextResponse.json(
        { error: "সব তথ্য সঠিকভাবে পূরণ করুন।" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!["bKash", "Nagad", "Rocket"].includes(payment_method)) {
      return NextResponse.json(
        { error: "শুধুমাত্র bKash, Nagad অথবা Rocket পেমেন্ট গ্রহণযোগ্য।" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!sender_number || !transaction_id) {
      return NextResponse.json(
        { error: "অগ্রিম পেমেন্টের নম্বর এবং Transaction ID আবশ্যক।" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const orderNumber = `IBRO-${Date.now().toString().slice(-6)}`;
    const cleanTrxId = String(transaction_id).trim().toUpperCase();

    const newOrder = {
      id: `ord-${Date.now()}`,
      order_number: orderNumber,
      customer_name: String(customer_name).trim(),
      phone: String(phone).trim(),
      customer_email: customer_email ? String(customer_email).trim() : "",
      customer_id: customer_id || null,
      delivery_address: String(delivery_address).trim(),
      items,
      subtotal: Number(subtotal),
      delivery_fee: Number(delivery_fee),
      advance_amount: Number(advance_amount),
      total: Number(total),
      payment_method,
      sender_number: String(sender_number).trim(),
      transaction_id: cleanTrxId,
      payment_status: "pending_verification",
      order_status: "Order Placed",
      status: "Order Placed",
      created_at: new Date().toISOString(),
    };

    const firstItem = items[0] || {};
    const itemSummary = items
      .map((it: any) => {
        const name = it?.name || it?.product_name || it?.title || "Item";
        const sz = it?.size || it?.selectedSize || "";
        const col = it?.color || it?.selectedColor || "";
        const qty = it?.quantity || it?.qty || 1;
        const variant = [sz && `Size: ${sz}`, col && `Color: ${col}`]
          .filter(Boolean)
          .join(", ");
        return `${name}${variant ? ` (${variant})` : ""} x${qty}`;
      })
      .join(" | ");

    const sendToBusinessHub = async () => {
      try {
        await fetch(
          "https://ibro-business-hub.vercel.app/api/webhooks/website-order",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(5000),
            body: JSON.stringify({
              order_number: orderNumber,
              customer_name: newOrder.customer_name,
              phone: newOrder.phone,
              address: newOrder.delivery_address,
              customer_id: newOrder.customer_id,
              product_name: itemSummary,
              size: firstItem?.size || firstItem?.selectedSize || "",
              color: firstItem?.color || firstItem?.selectedColor || "",
              total: Number(total),
              currency: "BDT",
              notes: `${itemSummary} · ${payment_method} (${cleanTrxId})`,
            }),
          }
        );
      } catch (hubErr) {
        console.error("Failed to notify IBRO Business Hub:", hubErr);
      }
    };

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const insertPayload: Record<string, unknown> = {
        order_number: newOrder.order_number,
        customer_name: newOrder.customer_name,
        phone: newOrder.phone,
        delivery_address: newOrder.delivery_address,
        items: newOrder.items,
        subtotal: newOrder.subtotal,
        delivery_fee: newOrder.delivery_fee,
        advance_amount: newOrder.advance_amount,
        total: newOrder.total,
        payment_method: newOrder.payment_method,
        sender_number: newOrder.sender_number,
        transaction_id: newOrder.transaction_id,
        payment_status: newOrder.payment_status,
        order_status: newOrder.order_status,
      };

      let { data, error } = await supabase
        .from("orders")
        .insert(insertPayload)
        .select()
        .single();

      if (error && (newOrder.customer_email || newOrder.customer_id)) {
        const retryRes = await supabase
          .from("orders")
          .insert({
            ...insertPayload,
            customer_email: newOrder.customer_email || null,
            customer_id: newOrder.customer_id || null,
          })
          .select()
          .single();
        if (!retryRes.error) {
          data = retryRes.data;
          error = null;
        }
      }

      if (error) {
        return NextResponse.json(
          { error: error.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      for (const it of items) {
        const prodId = it?.productId || it?.id;
        const qty = Number(it?.quantity || it?.qty || 1);
        if (prodId && qty > 0) {
          const { data: prodRow } = await supabase
            .from("products")
            .select("stock")
            .eq("id", prodId)
            .maybeSingle();
          if (prodRow && typeof prodRow.stock === "number") {
            const nextStock = Math.max(0, prodRow.stock - qty);
            await supabase
              .from("products")
              .update({ stock: nextStock })
              .eq("id", prodId);
          }
        }
      }

      if (newOrder.customer_id) {
        await createCustomerNotification({
          supabase,
          customerId: newOrder.customer_id,
          orderId: data?.id || newOrder.id,
          orderNumber,
          title: "অর্ডার প্লেস হয়েছে",
          message: `আপনার অর্ডার #${orderNumber} (মোট ৳${Number(total)}) গ্রহণ করা হয়েছে। পেমেন্ট যাচাই শেষে প্রসেসিং শুরু হবে।`,
        });
      }

      await sendToBusinessHub();
      return NextResponse.json(
        { order: data },
        { status: 201, headers: NO_STORE_HEADERS }
      );
    }

    await sendToBusinessHub();
    return NextResponse.json(
      { order: newOrder, mode: "local_fallback" },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { id, order_status, payment_status } = await req.json();
    const supabase = getSupabaseAdmin();
    if (supabase && id) {
      const updateFields: Record<string, string> = {};
      if (order_status) updateFields.order_status = order_status;
      if (payment_status) updateFields.payment_status = payment_status;

      const { error } = await supabase
        .from("orders")
        .update(updateFields)
        .eq("id", id);
      if (error) {
        return NextResponse.json(
          { error: error.message },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
    }
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "Update failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    const orderNumber = req.nextUrl.searchParams.get("order_number");

    if (!id && !orderNumber) {
      return NextResponse.json(
        { error: "Order id or order_number is required" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = getSupabaseAdmin();
    if (supabase) {
      if (id) {
        const { error } = await supabase.from("orders").delete().eq("id", id);
        if (error && orderNumber) {
          const fallbackRes = await supabase
            .from("orders")
            .delete()
            .eq("order_number", orderNumber);
          if (fallbackRes.error) {
            return NextResponse.json(
              { error: fallbackRes.error.message },
              { status: 500, headers: NO_STORE_HEADERS }
            );
          }
        } else if (error) {
          return NextResponse.json(
            { error: error.message },
            { status: 500, headers: NO_STORE_HEADERS }
          );
        }
      } else if (orderNumber) {
        const { error } = await supabase
          .from("orders")
          .delete()
          .eq("order_number", orderNumber);
        if (error) {
          return NextResponse.json(
            { error: error.message },
            { status: 500, headers: NO_STORE_HEADERS }
          );
        }
      }
    }

    return NextResponse.json({ deleted: true }, { headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Delete failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
