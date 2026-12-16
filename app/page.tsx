"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_SETTINGS,
  OrderItem,
  OrderRecord,
  ProductItem,
  StoreSettings,
} from "@/lib/defaultData";
import { getSupabaseClient } from "@/lib/supabase";

interface CustomerProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  password_text: string;
  avatar_url?: string;
  address?: string;
  role?: string;
}

interface DeliveryAddressItem {
  id: string;
  customer_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  district: string;
  upazila_thana: string;
  full_address: string;
  is_default: boolean;
}

interface CustomerNotificationItem {
  id: string;
  customer_id: string;
  order_number?: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface ProductReview {
  id: string;
  product_id: string;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface BannerConfig {
  id: string;
  media_type: "image" | "video";
  media_url: string;
  subtitle?: string;
  title?: string;
  description?: string;
  button_text?: string;
  button_link?: string;
  is_active: boolean;
}

type DashboardBucket =
  | "all"
  | "delivered"
  | "processing"
  | "in_transit"
  | "returned"
  | "cancelled";

const TRACKING_STEPS = [
  "Order Placed",
  "Processing",
  "In Review / Inquiry",
  "Courier Assigned",
  "In Transit",
  "Out for Delivery",
  "Delivered",
] as const;

function normalizeOrderStatus(rawStatus?: string): {
  bucket: Exclude<DashboardBucket, "all">;
  label: string;
  stepIndex: number;
  isException?: "returned" | "cancelled";
} {
  const s = String(rawStatus || "Order Placed").toLowerCase().trim();

  if (s.includes("cancel")) {
    return {
      bucket: "cancelled",
      label: "Cancelled",
      stepIndex: 1,
      isException: "cancelled",
    };
  }
  if (s.includes("return") || s.includes("partial")) {
    return {
      bucket: "returned",
      label: "Returned",
      stepIndex: 4,
      isException: "returned",
    };
  }
  if (s.includes("deliver") && !s.includes("out")) {
    return {
      bucket: "delivered",
      label: "Delivered",
      stepIndex: 6,
    };
  }
  if (s.includes("out for delivery") || s.includes("out_for_delivery")) {
    return {
      bucket: "in_transit",
      label: "Out for Delivery",
      stepIndex: 5,
    };
  }
  if (
    s.includes("transit") ||
    s.includes("courier") ||
    s.includes("shipped") ||
    s.includes("booked") ||
    s.includes("pickup")
  ) {
    return {
      bucket: "in_transit",
      label: "In Transit",
      stepIndex: s.includes("courier") || s.includes("booked") ? 3 : 4,
    };
  }
  if (s.includes("review") || s.includes("inquiry") || s.includes("hold")) {
    return {
      bucket: "processing",
      label: "In Review / Inquiry",
      stepIndex: 2,
    };
  }
  if (
    s.includes("process") ||
    s.includes("confirm") ||
    s.includes("pack") ||
    s.includes("new")
  ) {
    return {
      bucket: "processing",
      label: "Processing",
      stepIndex: 1,
    };
  }

  return {
    bucket: "processing",
    label: rawStatus || "Order Placed",
    stepIndex: 0,
  };
}

function CustomerOrdersTracker({
  orders,
  loading,
}: {
  orders: any[];
  loading: boolean;
}) {
  const [selectedBucket, setSelectedBucket] =
    useState<DashboardBucket>("all");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const result = {
      all: orders.length,
      delivered: 0,
      processing: 0,
      in_transit: 0,
      returned: 0,
      cancelled: 0,
    };
    for (const ord of orders) {
      const raw =
        ord.order_status || ord.status || ord.courier_status || "Order Placed";
      const norm = normalizeOrderStatus(raw);
      result[norm.bucket] += 1;
    }
    return result;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (selectedBucket === "all") return orders;
    return orders.filter((ord) => {
      const raw =
        ord.order_status || ord.status || ord.courier_status || "Order Placed";
      return normalizeOrderStatus(raw).bucket === selectedBucket;
    });
  }, [orders, selectedBucket]);

  const counterCards: {
    key: DashboardBucket;
    label: string;
    value: number;
  }[] = [
    { key: "all", label: "Total Orders", value: counts.all },
    { key: "delivered", label: "Delivered", value: counts.delivered },
    { key: "processing", label: "Processing", value: counts.processing },
    { key: "in_transit", label: "In Transit", value: counts.in_transit },
    { key: "returned", label: "Returned", value: counts.returned },
    { key: "cancelled", label: "Cancelled", value: counts.cancelled },
  ];

  if (loading) {
    return (
      <p className="text-xs text-[#8C7D74] text-center py-6">
        অর্ডার ও ট্র্যাকিং তথ্য লোড হচ্ছে...
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {counterCards.map((card) => {
          const active = selectedBucket === card.key;
          return (
            <button
              type="button"
              key={card.key}
              onClick={() => setSelectedBucket(card.key)}
              className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                active
                  ? "bg-[#26211F] text-white border-[#26211F]"
                  : "bg-[#FAF6F3] text-[#26211F] border-[#EFE6DF] hover:bg-[#F3EAE4]"
              }`}
            >
              <span
                className={`block text-[10px] uppercase tracking-wider ${
                  active ? "text-[#E5D8CE]" : "text-[#8C7D74]"
                }`}
              >
                {card.label}
              </span>
              <strong className="text-base font-bold">{card.value}</strong>
            </button>
          );
        })}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="text-center py-8 bg-[#FAF6F3] rounded-2xl border border-[#EFE6DF] px-4">
          <p className="text-xs text-[#6E6058]">
            এই ক্যাটাগরিতে কোনো অর্ডার পাওয়া যায়নি।
          </p>
        </div>
      ) : (
        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
          {filteredOrders.map((ord) => {
            const ordKey = String(ord.id || ord.order_number);
            const rawStatus =
              ord.order_status ||
              ord.status ||
              ord.courier_status ||
              "Order Placed";
            const norm = normalizeOrderStatus(rawStatus);
            const trackingCode =
              ord.tracking_code || ord.tracking_id || ord.consignment_id || "";
            const isExpanded = expandedOrderId === ordKey;
            const itemsList = Array.isArray(ord.items) ? ord.items : [];

            return (
              <div
                key={ordKey}
                className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#EFE6DF] text-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <strong className="text-[#26211F] text-sm">
                      #{ord.order_number}
                    </strong>
                    {trackingCode && (
                      <span className="ml-2 text-[11px] text-[#594E48] bg-white px-2 py-0.5 rounded-md border border-[#E5D8CE]">
                        Track: {trackingCode}
                      </span>
                    )}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E5D8CE] font-semibold text-[#9E6B6B]">
                    {norm.label}
                  </span>
                </div>

                {itemsList.length > 0 && (
                  <div className="space-y-1 bg-white/80 p-2 rounded-xl border border-[#EFE6DF]">
                    {itemsList.map((it: any, i: number) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 text-[11px] text-[#3E3530]"
                      >
                        <span className="truncate font-medium">
                          {it.name || it.product_name || "Item"}
                          {(it.size || it.color) && (
                            <span className="text-[#8C7D74] font-normal">
                              {" "}
                              ({[it.size, it.color].filter(Boolean).join(", ")})
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 font-semibold">
                          ×{it.quantity || it.qty || 1} · ৳
                          {Number(it.price || 0).toLocaleString("en-BD")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[#594E48]">
                  <span>
                    Total: <strong>৳{Number(ord.total || 0)}</strong> ·{" "}
                    {ord.payment_method || "COD"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedOrderId(isExpanded ? null : ordKey)
                    }
                    className="text-[11px] font-semibold text-[#9E6B6B] hover:underline cursor-pointer"
                  >
                    {isExpanded ? "Hide Timeline ▲" : "Track Parcel ▼"}
                  </button>
                </div>

                {isExpanded && (
                  <div className="pt-2 border-t border-[#E6DBD3] space-y-2">
                    <div className="text-[11px] font-semibold text-[#26211F]">
                      Parcel Tracking Timeline
                    </div>
                    <div className="space-y-1.5">
                      {TRACKING_STEPS.map((stepName, idx) => {
                        const completed = idx <= norm.stepIndex;
                        const current = idx === norm.stepIndex;
                        return (
                          <div
                            key={stepName}
                            className="flex items-center gap-2 text-[11px]"
                          >
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                completed
                                  ? "bg-emerald-600 text-white"
                                  : "bg-[#E8DFD8] text-[#8C7D74]"
                              }`}
                            >
                              {completed ? "✓" : idx + 1}
                            </span>
                            <span
                              className={
                                current
                                  ? "font-bold text-[#26211F]"
                                  : completed
                                  ? "text-[#3E3530]"
                                  : "text-[#8C7D74]"
                              }
                            >
                              {stepName}
                            </span>
                          </div>
                        );
                      })}
                      {norm.isException && (
                        <div className="flex items-center gap-2 text-[11px] font-bold text-red-600 pt-1">
                          <span>!</span>
                          <span>
                            Final Status:{" "}
                            {norm.isException === "returned"
                              ? "Returned to Hub / Seller"
                              : "Order Cancelled"}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-[#7E7068] pt-1">
                      Delivery Address:{" "}
                      {ord.delivery_address || ord.shipping_address || "—"}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MultipleAddressBook({
  customerId,
  defaultName,
  defaultPhone,
  onSelectAddress,
}: {
  customerId: string;
  defaultName: string;
  defaultPhone: string;
  onSelectAddress?: (formattedAddress: string) => void;
}) {
  const [addresses, setAddresses] = useState<DeliveryAddressItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [label, setLabel] = useState("Home");
  const [recipientName, setRecipientName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [district, setDistrict] = useState("");
  const [upazilaThana, setUpazilaThana] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const storageKey = `ibro_addresses_${customerId}`;

  useEffect(() => {
    setRecipientName(defaultName);
    setPhone(defaultPhone);
  }, [defaultName, defaultPhone]);

  useEffect(() => {
    let active = true;
    async function loadAddresses() {
      if (!customerId) return;
      setLoading(true);
      try {
        const supabase = getSupabaseClient();
        if (supabase) {
          const { data, error } = await supabase
            .from("customer_addresses")
            .select("*")
            .eq("customer_id", customerId)
            .order("is_default", { ascending: false })
            .order("created_at", { ascending: false });

          if (!error && Array.isArray(data) && active) {
            setAddresses(data as DeliveryAddressItem[]);
            localStorage.setItem(storageKey, JSON.stringify(data));
            return;
          }
        }
        const cached = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if (active && Array.isArray(cached)) {
          setAddresses(cached);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAddresses();
    return () => {
      active = false;
    };
  }, [customerId, storageKey]);

  const persistList = (nextList: DeliveryAddressItem[]) => {
    setAddresses(nextList);
    localStorage.setItem(storageKey, JSON.stringify(nextList));
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg("");
    if (!recipientName.trim() || !phone.trim() || !fullAddress.trim()) {
      setStatusMsg("নাম, ফোন এবং পূর্ণ ঠিকানা দিন।");
      return;
    }

    const newItem: DeliveryAddressItem = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `addr-${Date.now()}`,
      customer_id: customerId,
      label: label.trim() || "Home",
      recipient_name: recipientName.trim(),
      phone: phone.trim(),
      district: district.trim() || "Dhaka",
      upazila_thana: upazilaThana.trim() || "",
      full_address: fullAddress.trim(),
      is_default: addresses.length === 0,
    };

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("customer_addresses").insert(newItem);
    }

    const next = [newItem, ...addresses];
    persistList(next);
    setDistrict("");
    setUpazilaThana("");
    setFullAddress("");
    setStatusMsg("নতুন ডেলিভারি ঠিকানা যুক্ত হয়েছে।");

    if (onSelectAddress) {
      const combined = [
        newItem.full_address,
        newItem.upazila_thana,
        newItem.district,
      ]
        .filter(Boolean)
        .join(", ");
      onSelectAddress(combined);
    }
  };

  const handleSetDefault = async (addr: DeliveryAddressItem) => {
    const next = addresses.map((a) => ({
      ...a,
      is_default: a.id === addr.id,
    }));
    persistList(next);

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase
        .from("customer_addresses")
        .update({ is_default: false })
        .eq("customer_id", customerId);
      await supabase
        .from("customer_addresses")
        .update({ is_default: true })
        .eq("id", addr.id);
    }

    if (onSelectAddress) {
      const combined = [addr.full_address, addr.upazila_thana, addr.district]
        .filter(Boolean)
        .join(", ");
      onSelectAddress(combined);
    }
  };

  const handleDelete = async (id: string) => {
    const next = addresses.filter((a) => a.id !== id);
    persistList(next);

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("customer_addresses").delete().eq("id", id);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <form
        onSubmit={handleAddAddress}
        className="p-3.5 rounded-2xl bg-[#FAF6F3] border border-[#EFE6DF] space-y-2.5"
      >
        <div className="font-semibold text-[#26211F]">
          নতুন ডেলিভারি ঠিকানা যোগ করুন
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white"
          >
            <option value="Home">Home</option>
            <option value="Office">Office</option>
            <option value="Other">Other</option>
          </select>
          <input
            type="text"
            placeholder="প্রাপকের নাম *"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="tel"
            placeholder="ফোন নম্বর *"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white"
          />
          <input
            type="text"
            placeholder="জেলা (District)"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white"
          />
          <input
            type="text"
            placeholder="থানা / এলাকা"
            value={upazilaThana}
            onChange={(e) => setUpazilaThana(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white"
          />
        </div>

        <input
          type="text"
          placeholder="বাসা/হোল্ডিং, রোড, বিস্তারিত ঠিকানা *"
          value={fullAddress}
          onChange={(e) => setFullAddress(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-[#DFD1C7] bg-white"
        />

        {statusMsg && (
          <p className="text-[11px] font-medium text-[#9E6B6B]">{statusMsg}</p>
        )}

        <button
          type="submit"
          className="w-full py-2 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white font-semibold cursor-pointer"
        >
          + Save Delivery Address
        </button>
      </form>

      {loading ? (
        <p className="text-center text-[#8C7D74] py-4">ঠিকানা লোড হচ্ছে...</p>
      ) : addresses.length === 0 ? (
        <p className="text-center text-[#8C7D74] py-4">
          কোনো সংরক্ষিত ঠিকানা নেই।
        </p>
      ) : (
        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="p-3 rounded-2xl bg-white border border-[#EFE6DF] flex items-start justify-between gap-2"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <strong className="text-[#26211F]">{addr.label}</strong>
                  {addr.is_default && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                      Default
                    </span>
                  )}
                </div>
                <div className="text-[#3E3530]">
                  {addr.recipient_name} · {addr.phone}
                </div>
                <div className="text-[11px] text-[#7E7068]">
                  {[addr.full_address, addr.upazila_thana, addr.district]
                    .filter(Boolean)
                    .join(", ")}
                </div>
              </div>

              <div className="flex flex-col gap-1 shrink-0">
                {!addr.is_default && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr)}
                    className="px-2.5 py-1 rounded-lg bg-[#FAF6F3] hover:bg-[#EFE6DF] text-[10px] font-semibold cursor-pointer"
                  >
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(addr.id)}
                  className="px-2.5 py-1 rounded-lg text-red-600 hover:bg-red-50 text-[10px] font-semibold cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CustomerNotificationsList({ customerId }: { customerId: string }) {
  const [items, setItems] = useState<CustomerNotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const storageKey = `ibro_notifications_${customerId}`;

  useEffect(() => {
    let active = true;
    async function loadNotifications() {
      if (!customerId) return;
      setLoading(true);
      try {
        const supabase = getSupabaseClient();
        if (supabase) {
          const { data, error } = await supabase
            .from("notifications")
            .select("*")
            .eq("customer_id", customerId)
            .order("created_at", { ascending: false });

          if (!error && Array.isArray(data) && active) {
            setItems(data as CustomerNotificationItem[]);
            localStorage.setItem(storageKey, JSON.stringify(data));
            return;
          }
        }
        const cached = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if (active && Array.isArray(cached)) {
          setItems(cached);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadNotifications();
    return () => {
      active = false;
    };
  }, [customerId, storageKey]);

  const markAsRead = async (id: string) => {
    const next = items.map((n) => (n.id === id ? { ...n, is_read: true } : n));
    setItems(next);
    localStorage.setItem(storageKey, JSON.stringify(next));

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", id);
    }
  };

  if (loading) {
    return (
      <p className="text-xs text-[#8C7D74] text-center py-6">
        নোটিফিকেশন লোড হচ্ছে...
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-8 bg-[#FAF6F3] rounded-2xl border border-[#EFE6DF] px-4 text-xs text-[#6E6058]">
        এখনো কোনো নোটিফিকেশন আসেনি। অর্ডার বা কুরিয়ার আপডেট হলে এখানে দেখাবে।
      </div>
    );
  }

  return (
    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 text-xs">
      {items.map((n) => (
        <div
          key={n.id}
          onClick={() => !n.is_read && markAsRead(n.id)}
          className={`p-3 rounded-2xl border transition cursor-pointer ${
            n.is_read
              ? "bg-white border-[#EFE6DF] opacity-80"
              : "bg-[#FAF6F3] border-[#DFD1C7]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-[#26211F]">{n.title}</strong>
            {!n.is_read && (
              <span className="px-2 py-0.5 rounded-full bg-[#9E6B6B] text-white text-[10px] font-semibold">
                New
              </span>
            )}
          </div>
          <p className="text-[#594E48] mt-1 leading-relaxed">{n.message}</p>
          {n.order_number && (
            <span className="inline-block mt-1 text-[10px] text-[#8C7D74]">
              Order #{n.order_number}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

const DEFAULT_CATEGORIES = [
  { name: "Dresses", filterKey: "Women" },
  { name: "Tops", filterKey: "Women" },
  { name: "Shirts & Tees", filterKey: "Men" },
  { name: "Jackets", filterKey: "All" },
  { name: "Panjabi & Ethnic", filterKey: "Men" },
  { name: "Accessories", filterKey: "All" },
];

function withCacheBust(url: string, versionKey?: string | number): string {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  const v = versionKey ?? Date.now();
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(String(v))}`;
}

export default function Home() {
  const [loadingStore, setLoadingStore] = useState<boolean>(true);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, { size: string; color: string }>
  >({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [dataVersion, setDataVersion] = useState<number>(Date.now());

  const [heroBanner, setHeroBanner] = useState<BannerConfig>({
    id: "hero_banner",
    media_type: "image",
    media_url: DEFAULT_SETTINGS.heroBannerUrl,
    subtitle: DEFAULT_SETTINGS.heroBadge || "NEW COLLECTION",
    title: `${DEFAULT_SETTINGS.heroTitleLine1 || "Style That"} ${
      DEFAULT_SETTINGS.heroTitleItalic || "Feels Like You"
    }`,
    description: DEFAULT_SETTINGS.heroDescription,
    button_text: "Shop Now",
    button_link: "#shop",
    is_active: true,
  });

  const [discountBanner, setDiscountBanner] = useState<BannerConfig>({
    id: "discount_banner",
    media_type: "image",
    media_url: "",
    subtitle: "SPECIAL OFFER",
    title: "Up to 50% Off",
    description:
      "Refresh your wardrobe with our exclusive seasonal sale across curated essentials.",
    button_text: "Shop Sale",
    button_link: "#shop",
    is_active: false,
  });

  const [currentUser, setCurrentUser] = useState<CustomerProfile | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<
    "details" | "orders" | "addresses" | "notifications"
  >("details");
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [pendingProductAfterAuth, setPendingProductAfterAuth] =
    useState<ProductItem | null>(null);
  const [pendingReviewProductAfterAuth, setPendingReviewProductAfterAuth] =
    useState<ProductItem | null>(null);
  const [openCheckoutAfterAuth, setOpenCheckoutAfterAuth] = useState(false);

  const [authIdentifier, setAuthIdentifier] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editAvatarUrl, setEditAvatarUrl] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewModalProduct, setReviewModalProduct] =
    useState<ProductItem | null>(null);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState<string>("");
  const [reviewMessage, setReviewMessage] = useState<string>("");

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryZone, setDeliveryZone] = useState<"inside" | "outside">(
    "inside"
  );
  const [paymentMethod, setPaymentMethod] = useState<
    "bKash" | "Nagad" | "Rocket"
  >("bKash");
  const [senderNumber, setSenderNumber] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{
    orderNumber: string;
    total: number;
    advance: number;
  } | null>(null);
  const [orderError, setOrderError] = useState("");

  const syncProfileForm = (user: CustomerProfile) => {
    const resolvedAddress = user.address || "";
    setCurrentUser({ ...user, address: resolvedAddress });
    setEditName(user.full_name || "");
    setEditPhone(user.phone || "");
    setEditAddress(resolvedAddress);
    setEditPassword(user.password_text || "");
    setEditAvatarUrl(user.avatar_url || "");
    setCustomerName(user.full_name || "");
    setPhone(user.phone || "");
    setAddress(resolvedAddress);
  };

  const redirectToCreateProfile = (options?: {
    message?: string;
    productForBag?: ProductItem;
    productForReview?: ProductItem;
    openBag?: boolean;
  }) => {
    setAuthError("");
    setAuthMode("register");
    setAuthMessage(
      options?.message ||
        "অর্ডার বা রেটিং দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।"
    );
    setPendingProductAfterAuth(options?.productForBag || null);
    setPendingReviewProductAfterAuth(options?.productForReview || null);
    setOpenCheckoutAfterAuth(Boolean(options?.openBag));
    setProfileModalOpen(true);
  };

  const completePendingRedirectAfterAuth = (user: CustomerProfile) => {
    const productToAdd = pendingProductAfterAuth;
    const productToReview = pendingReviewProductAfterAuth;
    const shouldOpenBag = openCheckoutAfterAuth;

    setPendingProductAfterAuth(null);
    setPendingReviewProductAfterAuth(null);
    setOpenCheckoutAfterAuth(false);
    setProfileModalOpen(false);

    if (productToAdd && productToAdd.stock > 0 && productToAdd.active) {
      const sel = selectedVariants[productToAdd.id] || {
        size: productToAdd.sizes?.[0] || "M",
        color: productToAdd.colors?.[0] || "Default",
      };
      setCart((prev) => {
        const idx = prev.findIndex(
          (item) =>
            item.productId === productToAdd.id &&
            item.size === sel.size &&
            item.color === sel.color
        );
        if (idx > -1) {
          const updated = [...prev];
          updated[idx].quantity += 1;
          return updated;
        }
        return [
          ...prev,
          {
            productId: productToAdd.id,
            name: productToAdd.name,
            sku: productToAdd.sku,
            size: sel.size,
            color: sel.color,
            quantity: 1,
            price: productToAdd.price,
          },
        ];
      });
      setCustomerName(user.full_name || "");
      setPhone(user.phone || "");
      if (user.address) setAddress(user.address);
      setOrderSuccess(null);
      setCheckoutOpen(true);
      return;
    }

    if (shouldOpenBag) {
      setCustomerName(user.full_name || "");
      setPhone(user.phone || "");
      if (user.address) setAddress(user.address);
      setCheckoutOpen(true);
      return;
    }

    if (productToReview) {
      setReviewMessage("");
      setReviewModalProduct(productToReview);
    }
  };

  useEffect(() => {
    let active = true;

    async function loadStoreData() {
      const nowStamp = Date.now();
      let cachedSession: CustomerProfile | null = null;

      try {
        const localWishlist = localStorage.getItem("ibro_wishlist");
        if (localWishlist && active) {
          setWishlist(JSON.parse(localWishlist));
        }

        const localSession = localStorage.getItem("ibro_active_customer");
        if (localSession) {
          cachedSession = JSON.parse(localSession) as CustomerProfile;
          if (active && cachedSession) {
            syncProfileForm(cachedSession);
          }
        }
      } catch {
        // Ignore storage parse error
      }

      try {
        const [sRes, pRes] = await Promise.all([
          fetch(`/api/settings?t=${nowStamp}`, { cache: "no-store" }).catch(
            () => null
          ),
          fetch(`/api/products?t=${nowStamp}`, { cache: "no-store" }).catch(
            () => null
          ),
        ]);

        let mergedSettings: StoreSettings = { ...DEFAULT_SETTINGS };
        if (sRes && sRes.ok) {
          const sData = await sRes.json();
          if (sData.settings) {
            mergedSettings = { ...mergedSettings, ...sData.settings };
          }
        } else {
          const localSettings = localStorage.getItem("ibro_store_settings");
          if (localSettings) {
            mergedSettings = { ...mergedSettings, ...JSON.parse(localSettings) };
          }
        }

        if (active) {
          setSettings(mergedSettings);
          setDataVersion(nowStamp);
          localStorage.setItem(
            "ibro_store_settings",
            JSON.stringify(mergedSettings)
          );
        }

        let publishedProducts: ProductItem[] = [];
        if (pRes && pRes.ok) {
          const pData = await pRes.json();
          if (pData.configured && Array.isArray(pData.products)) {
            publishedProducts = pData.products.filter(
              (item: ProductItem) => Boolean(item.active)
            );
            localStorage.setItem(
              "ibro_published_products",
              JSON.stringify(publishedProducts)
            );
          } else {
            const savedAdminProducts = localStorage.getItem(
              "ibro_store_products"
            );
            if (savedAdminProducts) {
              const parsed = JSON.parse(savedAdminProducts) as ProductItem[];
              publishedProducts = parsed.filter((item) => Boolean(item.active));
            }
          }
        } else {
          const cachedPublished = localStorage.getItem(
            "ibro_published_products"
          );
          if (cachedPublished) {
            publishedProducts = JSON.parse(cachedPublished);
          }
        }

        if (active) {
          setProducts(publishedProducts);
        }

        const supabase = getSupabaseClient();
        if (supabase) {
          const { data: bannerRows } = await supabase
            .from("site_banners")
            .select("*");
          if (Array.isArray(bannerRows) && active) {
            const heroRow = bannerRows.find((b) => b.id === "hero_banner");
            const discRow = bannerRows.find((b) => b.id === "discount_banner");
            if (heroRow) setHeroBanner(heroRow);
            if (discRow) setDiscountBanner(discRow);
          }

          const { data: reviewRows, error: revErr } = await supabase
            .from("product_reviews")
            .select(
              "id, product_id, customer_id, rating, comment, created_at, customer_profiles(full_name, email, phone)"
            )
            .order("created_at", { ascending: false });

          if (!revErr && Array.isArray(reviewRows) && active) {
            const mapped: ProductReview[] = reviewRows.map((r: any) => ({
              id: r.id,
              product_id: r.product_id,
              customer_id: r.customer_id,
              customer_name: r.customer_profiles?.full_name || "Customer",
              customer_email: r.customer_profiles?.email || "",
              customer_phone: r.customer_profiles?.phone || "",
              rating: r.rating,
              comment: r.comment || "",
              created_at: r.created_at,
            }));
            setReviews(mapped);
            localStorage.setItem("ibro_product_reviews", JSON.stringify(mapped));
          }

          if (cachedSession?.id || cachedSession?.email) {
            let query = supabase.from("customer_profiles").select("*");
            if (cachedSession.id) {
              query = query.eq("id", cachedSession.id);
            } else if (cachedSession.email) {
              query = query.eq("email", cachedSession.email.toLowerCase());
            }
            const { data: freshProfile } = await query.maybeSingle();
            if (freshProfile && active) {
              const mergedUser: CustomerProfile = {
                ...cachedSession,
                ...(freshProfile as CustomerProfile),
              };
              syncProfileForm(mergedUser);
              localStorage.setItem(
                "ibro_active_customer",
                JSON.stringify(mergedUser)
              );
            }
          }
        } else {
          const localReviews = localStorage.getItem("ibro_product_reviews");
          if (localReviews && active) {
            setReviews(JSON.parse(localReviews));
          }
        }
      } catch {
        // Keep clean empty state
      } finally {
        if (active) {
          setLoadingStore(false);
        }
      }
    }

    loadStoreData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    async function loadCustomerOrders() {
      if (!currentUser) {
        setCustomerOrders([]);
        return;
      }
      setLoadingOrders(true);
      try {
        const normalizeOrderRow = (o: any) => ({
          ...o,
          order_status:
            o.order_status || o.status || o.courier_status || "Order Placed",
          tracking_code:
            o.tracking_code || o.tracking_id || o.consignment_id || "",
        });

        const res = await fetch(`/api/orders?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.orders)) {
            const matchedRemote = data.orders
              .filter(
                (o: any) =>
                  o.phone === currentUser.phone ||
                  (o.customer_email &&
                    o.customer_email.toLowerCase() ===
                      currentUser.email.toLowerCase()) ||
                  (o.customer_id && o.customer_id === currentUser.id)
              )
              .map(normalizeOrderRow);
            setCustomerOrders(matchedRemote);
            return;
          }
        }

        const localOrders: OrderRecord[] = JSON.parse(
          localStorage.getItem("ibro_store_orders") || "[]"
        );
        const matchedLocal = localOrders
          .filter(
            (o: any) =>
              o.phone === currentUser.phone ||
              (o.customer_email &&
                o.customer_email.toLowerCase() ===
                  currentUser.email.toLowerCase()) ||
              (o.customer_id && o.customer_id === currentUser.id)
          )
          .map(normalizeOrderRow);
        setCustomerOrders(matchedLocal);
      } catch {
        // Keep current orders
      } finally {
        setLoadingOrders(false);
      }
    }
    loadCustomerOrders();
  }, [currentUser, orderSuccess]);

  useEffect(() => {
    const sAny = settings as any;
    const isHeroVideo =
      sAny.heroMediaType === "video" ||
      /\.(mp4|webm|ogg)(\?|$)/i.test(settings.heroBannerUrl || "");

    setHeroBanner((prev) => ({
      ...prev,
      media_type: isHeroVideo ? "video" : "image",
      media_url: settings.heroBannerUrl || prev.media_url,
      subtitle: settings.heroBadge || prev.subtitle,
      title:
        `${settings.heroTitleLine1 || ""} ${
          settings.heroTitleItalic || ""
        }`.trim() || prev.title,
      description: settings.heroDescription || prev.description,
      is_active: sAny.showHeroBanner !== false,
    }));

    if (
      sAny.discountBannerUrl ||
      typeof sAny.showDiscountBanner === "boolean"
    ) {
      const isDiscVideo =
        sAny.discountMediaType === "video" ||
        /\.(mp4|webm|ogg)(\?|$)/i.test(sAny.discountBannerUrl || "");
      setDiscountBanner((prev) => ({
        ...prev,
        media_type: isDiscVideo ? "video" : "image",
        media_url: sAny.discountBannerUrl || prev.media_url,
        title: sAny.discountBannerTitle || prev.title,
        subtitle: sAny.discountBannerSubtitle || prev.subtitle,
        description: sAny.discountBannerDescription || prev.description,
        is_active: Boolean(sAny.showDiscountBanner),
      }));
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--primary", settings.primaryColor || "#203746");
    root.style.setProperty("--accent-bg", settings.accentBgColor || "#dcebf0");
    root.style.setProperty("--page-bg", settings.pageBgColor || "#fbfcfa");

    if (settings.fontFamily === "Hind Siliguri + Playfair Display") {
      root.style.setProperty("--font-body", "'Hind Siliguri', sans-serif");
      root.style.setProperty("--font-heading", "'Playfair Display', serif");
    } else if (settings.fontFamily === "Inter + Cormorant Garamond") {
      root.style.setProperty("--font-body", "'Inter', sans-serif");
      root.style.setProperty("--font-heading", "'Cormorant Garamond', serif");
    } else {
      root.style.setProperty("--font-body", "'DM Sans', sans-serif");
      root.style.setProperty("--font-heading", "'Playfair Display', serif");
    }
  }, [settings]);

  const activeProducts = products.filter((p) => Boolean(p.active));
  const shown = activeProducts.filter(
    (p) =>
      (filter === "All" ||
        p.gender === filter ||
        p.category.toLowerCase().includes(filter.toLowerCase())) &&
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()))
  );

  const getProductSelection = (p: ProductItem) => {
    return (
      selectedVariants[p.id] || {
        size: p.sizes?.[0] || "M",
        color: p.colors?.[0] || "Default",
      }
    );
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      localStorage.setItem("ibro_wishlist", JSON.stringify(next));
      return next;
    });
  };

  const getProductRatingStats = useMemo(() => {
    return (productId: string) => {
      const pReviews = reviews.filter((r) => r.product_id === productId);
      if (pReviews.length === 0) return { avg: 0, count: 0, list: [] };
      const sum = pReviews.reduce(
        (acc, item) => acc + Number(item.rating || 5),
        0
      );
      return {
        avg: Number((sum / pReviews.length).toFixed(1)),
        count: pReviews.length,
        list: pReviews,
      };
    };
  }, [reviews]);

  const addToBag = (p: ProductItem) => {
    if (!p.active || p.stock <= 0) return;

    if (!currentUser) {
      redirectToCreateProfile({
        message:
          "অর্ডার করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন। প্রোফাইল তৈরি হলেই ব্যাগে প্রোডাক্ট যুক্ত হয়ে অর্ডার করতে পারবেন।",
        productForBag: p,
      });
      return;
    }

    const sel = getProductSelection(p);
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.productId === p.id &&
          item.size === sel.size &&
          item.color === sel.color
      );
      if (idx > -1) {
        const updated = [...prev];
        updated[idx].quantity += 1;
        return updated;
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          size: sel.size,
          color: sel.color,
          quantity: 1,
          price: p.price,
        },
      ];
    });
    setCheckoutOpen(true);
    setOrderSuccess(null);
  };

  const handleOpenBag = () => {
    if (!currentUser) {
      redirectToCreateProfile({
        message:
          "অর্ডার বা ব্যাগ চেকআউট করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
        openBag: true,
      });
      return;
    }
    setCheckoutOpen(true);
  };

  const handleOpenReviewModal = (p: ProductItem) => {
    if (!currentUser) {
      redirectToCreateProfile({
        message:
          "রেটিং বা রিভিউ দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
        productForReview: p,
      });
      return;
    }
    setReviewMessage("");
    setReviewModalProduct(p);
  };

  const updateQty = (index: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      next[index].quantity += delta;
      if (next[index].quantity <= 0) next.splice(index, 1);
      return next;
    });
  };

  const saveCustomerToStore = async (profile: CustomerProfile) => {
    const normalizedProfile: CustomerProfile = {
      ...profile,
      address: profile.address || "",
      role: profile.role || "customer",
    };

    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("customer_profiles").upsert(
        {
          id: normalizedProfile.id,
          full_name: normalizedProfile.full_name,
          email: normalizedProfile.email,
          phone: normalizedProfile.phone,
          address: normalizedProfile.address || "",
          role: normalizedProfile.role || "customer",
          password_text: normalizedProfile.password_text,
          avatar_url: normalizedProfile.avatar_url || null,
        },
        { onConflict: "email" }
      );
      if (error) {
        throw new Error(error.message);
      }
    }

    const existing: CustomerProfile[] = JSON.parse(
      localStorage.getItem("ibro_customers") || "[]"
    );
    const idx = existing.findIndex(
      (c) =>
        c.id === normalizedProfile.id ||
        (normalizedProfile.email &&
          c.email.toLowerCase() === normalizedProfile.email.toLowerCase()) ||
        c.phone === normalizedProfile.phone
    );
    if (idx > -1) {
      existing[idx] = { ...existing[idx], ...normalizedProfile };
    } else {
      existing.unshift(normalizedProfile);
    }
    localStorage.setItem("ibro_customers", JSON.stringify(existing));
    localStorage.setItem(
      "ibro_active_customer",
      JSON.stringify(normalizedProfile)
    );
  };

  const handleCustomerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthMessage("");

    if (
      !regName.trim() ||
      !regEmail.trim() ||
      !regPhone.trim() ||
      !regPassword.trim()
    ) {
      setAuthError("নাম, ইমেইল, ফোন নাম্বার এবং পাসওয়ার্ড দিন।");
      return;
    }

    if (regPassword.length < 4) {
      setAuthError("পাসওয়ার্ড অন্তত ৪ অক্ষরের হতে হবে।");
      return;
    }

    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPhone = regPhone.trim();

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: existingRemote } = await supabase
        .from("customer_profiles")
        .select("id, email, phone")
        .or(`email.eq.${cleanEmail},phone.eq.${cleanPhone}`)
        .maybeSingle();

      if (existingRemote) {
        setAuthError(
          "এই ইমেইল বা ফোন নাম্বার দিয়ে আগেই প্রোফাইল তৈরি করা আছে। অনুগ্রহ করে Login করুন।"
        );
        return;
      }
    }

    const existing: CustomerProfile[] = JSON.parse(
      localStorage.getItem("ibro_customers") || "[]"
    );
    const duplicate = existing.find(
      (c) => c.email.toLowerCase() === cleanEmail || c.phone === cleanPhone
    );
    if (duplicate) {
      setAuthError(
        "এই ইমেইল বা ফোন নাম্বার দিয়ে আগেই প্রোফাইল তৈরি করা আছে। অনুগ্রহ করে Login করুন।"
      );
      return;
    }

    const newProfile: CustomerProfile = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `cust-${Date.now()}`,
      full_name: regName.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      address: regAddress.trim(),
      role: "customer",
      password_text: regPassword,
      avatar_url: "",
    };

    try {
      await saveCustomerToStore(newProfile);
      syncProfileForm(newProfile);
      setProfileTab("details");
      setRegName("");
      setRegEmail("");
      setRegPhone("");
      setRegAddress("");
      setRegPassword("");
      completePendingRedirectAfterAuth(newProfile);
    } catch (err: any) {
      setAuthError(
        err?.message || "Supabase-এ প্রোফাইল সেভ করতে সমস্যা হয়েছে।"
      );
    }
  };

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthMessage("");

    const idVal = authIdentifier.trim().toLowerCase();
    let matched: CustomerProfile | null = null;

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from("customer_profiles")
        .select("*")
        .or(`email.eq.${idVal},phone.eq.${authIdentifier.trim()}`)
        .eq("password_text", authPassword)
        .maybeSingle();
      if (data) matched = data as CustomerProfile;
    }

    if (!matched) {
      const existing: CustomerProfile[] = JSON.parse(
        localStorage.getItem("ibro_customers") || "[]"
      );
      matched =
        existing.find(
          (c) =>
            (c.email.toLowerCase() === idVal ||
              c.phone === authIdentifier.trim()) &&
            c.password_text === authPassword
        ) || null;
    }

    if (!matched) {
      setAuthError("ইমেইল/ফোন নাম্বার অথবা পাসওয়ার্ড সঠিক নয়।");
      return;
    }

    syncProfileForm(matched);
    localStorage.setItem("ibro_active_customer", JSON.stringify(matched));
    setProfileTab("details");
    setAuthIdentifier("");
    setAuthPassword("");
    completePendingRedirectAfterAuth(matched);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    setAuthError("");
    setAuthMessage("");
    setUploadingAvatar(true);

    try {
      let finalUrl = "";
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        if (res.ok) {
          const data = await res.json();
          if (data.url) finalUrl = withCacheBust(data.url, Date.now());
        }
      } catch {
        // Fallback below
      }

      if (!finalUrl) {
        finalUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });
      }

      const updated: CustomerProfile = { ...currentUser, avatar_url: finalUrl };
      setCurrentUser(updated);
      setEditAvatarUrl(finalUrl);
      setDataVersion(Date.now());
      await saveCustomerToStore(updated);
      setAuthMessage("প্রোফাইল পিকচার আপডেট হয়েছে!");
    } catch (err: any) {
      setAuthError(err?.message || "ছবি আপলোড করতে সমস্যা হয়েছে।");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setAuthError("");
    setAuthMessage("");

    if (!editName.trim() || !editPhone.trim()) {
      setAuthError("নাম এবং ফোন নাম্বার ফাঁকা রাখা যাবে না।");
      return;
    }

    const updated: CustomerProfile = {
      ...currentUser,
      full_name: editName.trim(),
      phone: editPhone.trim(),
      address: editAddress.trim(),
      password_text: editPassword.trim() || currentUser.password_text,
      avatar_url: editAvatarUrl || currentUser.avatar_url,
    };

    try {
      await saveCustomerToStore(updated);
      syncProfileForm(updated);
      setDataVersion(Date.now());
      setAuthMessage("প্রোফাইলের তথ্য সফলভাবে সেভ হয়েছে!");
    } catch (err: any) {
      setAuthError(err?.message || "প্রোফাইল আপডেট করতে সমস্যা হয়েছে।");
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCustomerOrders([]);
    setProfileTab("details");
    setAuthMode("register");
    localStorage.removeItem("ibro_active_customer");
    setAuthMessage("লগআউট সম্পন্ন হয়েছে।");
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalProduct) return;
    setReviewMessage("");

    if (!currentUser) {
      const targetProd = reviewModalProduct;
      setReviewModalProduct(null);
      redirectToCreateProfile({
        message:
          "রেটিং বা কমেন্ট দেওয়ার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
        productForReview: targetProd,
      });
      return;
    }

    const newReview: ProductReview = {
      id:
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `rev-${Date.now()}`,
      product_id: reviewModalProduct.id,
      customer_id: currentUser.id,
      customer_name: currentUser.full_name,
      customer_email: currentUser.email,
      customer_phone: currentUser.phone,
      rating: ratingInput,
      comment: commentInput.trim(),
      created_at: new Date().toISOString(),
    };

    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("product_reviews").insert({
        id: newReview.id,
        product_id: newReview.product_id,
        customer_id: newReview.customer_id,
        rating: newReview.rating,
        comment: newReview.comment,
      });
      if (error) {
        setReviewMessage(`রিভিউ সেভ করতে সমস্যা হয়েছে: ${error.message}`);
        return;
      }
    }

    const updatedReviews = [newReview, ...reviews];
    setReviews(updatedReviews);
    localStorage.setItem(
      "ibro_product_reviews",
      JSON.stringify(updatedReviews)
    );

    setCommentInput("");
    setRatingInput(5);
    setReviewMessage("আপনার রেটিং ও কমেন্ট সফলভাবে যুক্ত হয়েছে!");
  };

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const deliveryFee =
    cart.length === 0
      ? 0
      : deliveryZone === "inside"
      ? Number(settings.deliveryFeeInsideDhaka)
      : Number(settings.deliveryFeeOutsideDhaka);
  const grandTotal = subtotal + deliveryFee;
  const requiredAdvance = Math.min(
    Number(settings.advancePaymentAmount || 150),
    grandTotal
  );

  const getMerchantNumber = () => {
    if (paymentMethod === "bKash") return settings.bkashNumber;
    if (paymentMethod === "Nagad") return settings.nagadNumber;
    return settings.rocketNumber;
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError("");

    if (!currentUser) {
      setCheckoutOpen(false);
      redirectToCreateProfile({
        message:
          "অর্ডার সম্পন্ন করার আগে অনুগ্রহ করে আপনার কাস্টমার প্রোফাইল তৈরি করুন।",
        openBag: true,
      });
      return;
    }

    if (cart.length === 0) {
      setOrderError("আপনার ব্যাগে কোনো প্রোডাক্ট নেই।");
      return;
    }
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      setOrderError("অনুগ্রহ করে নাম, মোবাইল নম্বর এবং পূর্ণ ঠিকানা দিন।");
      return;
    }
    if (!senderNumber.trim() || !transactionId.trim()) {
      setOrderError(
        "অর্ডার সম্পন্ন করতে যে নম্বর থেকে টাকা পাঠিয়েছেন এবং Transaction ID অবশ্যই দিতে হবে।"
      );
      return;
    }

    setSubmitting(true);
    const payload = {
      customer_name: customerName.trim(),
      phone: phone.trim(),
      customer_email: currentUser.email,
      customer_id: currentUser.id,
      delivery_address: address.trim(),
      items: cart,
      subtotal,
      delivery_fee: deliveryFee,
      advance_amount: requiredAdvance,
      total: grandTotal,
      payment_method: paymentMethod,
      sender_number: senderNumber.trim(),
      transaction_id: transactionId.trim().toUpperCase(),
    };

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "অর্ডার সাবমিট করতে সমস্যা হয়েছে।");
      }

      const existingOrders = JSON.parse(
        localStorage.getItem("ibro_store_orders") || "[]"
      );
      localStorage.setItem(
        "ibro_store_orders",
        JSON.stringify([data.order, ...existingOrders])
      );

      setOrderSuccess({
        orderNumber: data.order.order_number,
        total: grandTotal,
        advance: requiredAdvance,
      });
      setCart([]);
      setSenderNumber("");
      setTransactionId("");
    } catch (err: unknown) {
      setOrderError(err instanceof Error ? err.message : "Order failed");
    } finally {
      setSubmitting(false);
    }
  };

  const totalBagCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cleanWhatsapp = (settings.whatsappNumber || "8801700000000").replace(
    /[^0-9]/g,
    ""
  );

  const colorDotMap: Record<string, string> = {
    Black: "#1E1E1E",
    White: "#F4F4F4",
    Navy: "#1D3557",
    Blue: "#3B6E8C",
    "Sky Blue": "#69A7C9",
    Red: "#B84A4A",
    Pink: "#D49A9A",
    Beige: "#D8C7B8",
    Brown: "#6E4F3A",
    Green: "#3A6B5C",
    Sage: "#8FA89B",
    Olive: "#6B705C",
    Cream: "#F3ECE0",
    Charcoal: "#36454F",
    Sand: "#C2B280",
    Khaki: "#C3B091",
    Grey: "#8E9299",
  };

  return (
    <main className="min-h-screen bg-[#FCF9F7] text-[#26211F]">
      <div className="w-full bg-[#F6EFEA] border-b border-[#ECE2DA] py-2 px-4 text-[11px] md:text-xs text-[#5B504A]">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>✦ Reliable delivery across Bangladesh</span>
          <span>✦ Verified Advance Payment Protection</span>
          <span>✦ Customer care &amp; 24/7 support</span>
        </div>
      </div>

      <header className="sticky top-0 z-30 bg-[#FCF9F7]/95 backdrop-blur border-b border-[#EFE6DF]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <a className="logo flex items-center gap-2.5 shrink-0" href="#">
            {settings.logoUrl ? (
              <img
                src={withCacheBust(settings.logoUrl, dataVersion)}
                alt={settings.siteName}
                style={{
                  width: "36px",
                  height: "36px",
                  minWidth: "36px",
                  minHeight: "36px",
                  maxWidth: "36px",
                  maxHeight: "36px",
                  objectFit: "cover",
                  borderRadius: "9999px",
                  border: "1px solid #E5D8CE",
                }}
              />
            ) : (
              <span className="h-8 w-8 rounded-full bg-[#F3E5E3] text-[#9E6B6B] flex items-center justify-center font-serif text-base">
                ♡
              </span>
            )}
            <span className="font-serif text-xl tracking-tight text-[#26211F]">
              {settings.siteName}{" "}
              <small className="block text-[10px] tracking-[0.18em] uppercase font-sans text-[#7E7068]">
                {settings.siteSubName}
              </small>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[#4B413C]">
            <a
              href="#shop"
              onClick={() => setFilter("All")}
              className="hover:text-[#9E6B6B] transition"
            >
              Shop
            </a>
            <a
              href="#shop"
              onClick={() => setFilter("Men")}
              className="hover:text-[#9E6B6B] transition"
            >
              Men
            </a>
            <a
              href="#shop"
              onClick={() => setFilter("Women")}
              className="hover:text-[#9E6B6B] transition"
            >
              Women
            </a>
            {discountBanner.is_active && (
              <a
                href="#special-offer"
                className="hover:text-[#9E6B6B] transition"
              >
                Offers
              </a>
            )}
            <a
              href="/admin"
              className="hover:text-[#9E6B6B] transition font-medium"
            >
              Admin
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center bg-white border border-[#E5D8CE] rounded-full px-3 py-1">
              <input
                type="text"
                placeholder="Search..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-28 md:w-36 text-xs bg-transparent focus:outline-none text-[#26211F]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-[11px] text-[#7E7068] hover:text-[#26211F] ml-1 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSearchBar((prev) => !prev)}
              aria-label="Search"
              className="sm:hidden p-2 rounded-full hover:bg-[#F3EAE4] text-[#3A322E] transition cursor-pointer"
            >
              🔍
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthMessage("");
                setPendingProductAfterAuth(null);
                setPendingReviewProductAfterAuth(null);
                setOpenCheckoutAfterAuth(false);
                if (!currentUser) setAuthMode("register");
                setProfileTab("details");
                setProfileModalOpen(true);
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#E5D8CE] bg-white hover:bg-[#F7EFEA] text-xs font-medium text-[#26211F] transition cursor-pointer"
            >
              {currentUser?.avatar_url ? (
                <img
                  src={withCacheBust(currentUser.avatar_url, dataVersion)}
                  alt={currentUser.full_name}
                  style={{
                    width: "24px",
                    height: "24px",
                    minWidth: "24px",
                    minHeight: "24px",
                    maxWidth: "24px",
                    maxHeight: "24px",
                    objectFit: "cover",
                    borderRadius: "9999px",
                  }}
                />
              ) : (
                <span>👤</span>
              )}
              <span className="max-w-[95px] truncate">
                {currentUser ? currentUser.full_name : "Create Profile"}
              </span>
            </button>

            <button
              type="button"
              className="bag-btn px-4 py-2 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold tracking-wide transition cursor-pointer"
              onClick={handleOpenBag}
            >
              Bag ({totalBagCount})
            </button>
          </div>
        </div>

        {showSearchBar && (
          <div className="border-t border-[#EFE6DF] bg-[#FCF9F7] px-4 md:px-8 py-3">
            <div className="max-w-3xl mx-auto flex items-center gap-2">
              <input
                type="text"
                placeholder="Search products, category or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full px-4 py-2 rounded-full border border-[#DFD1C7] bg-white text-sm focus:outline-none focus:border-[#9E6B6B]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-xs text-[#7E7068] hover:text-[#26211F] px-2 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {heroBanner.is_active && heroBanner.media_url && (
        <section className="hero relative w-full min-h-[460px] md:min-h-[580px] flex items-center overflow-hidden bg-[#EFE6DF]">
          {heroBanner.media_type === "video" ? (
            <video
              key={withCacheBust(heroBanner.media_url, dataVersion)}
              src={withCacheBust(heroBanner.media_url, dataVersion)}
              autoPlay
              loop
              muted
              playsInline
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <img
              src={withCacheBust(heroBanner.media_url, dataVersion)}
              alt={heroBanner.title || "Hero banner"}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-r from-[#FCF9F7]/95 via-[#FCF9F7]/75 to-transparent" />

          <div className="relative z-10 max-w-7xl mx-auto w-full px-6 md:px-10 py-14">
            <div className="max-w-xl">
              <small className="block text-[11px] uppercase tracking-[0.22em] text-[#8A6A62] font-semibold">
                {heroBanner.subtitle || settings.heroBadge || "NEW COLLECTION"}
              </small>
              <h1 className="mt-3 font-serif text-4xl sm:text-5xl md:text-6xl text-[#26211F] leading-[1.12]">
                {settings.heroTitleLine1}{" "}
                <i className="italic font-normal text-[#9E6B6B]">
                  {settings.heroTitleItalic}
                </i>
              </h1>
              <p className="mt-4 text-sm md:text-base text-[#594E48] leading-relaxed max-w-md">
                {heroBanner.description || settings.heroDescription}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  className="button inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-sm font-medium transition shadow-sm"
                  href={heroBanner.button_link || "#shop"}
                >
                  {heroBanner.button_text || "Shop Now"} →
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {settings.showTrustBar && (
        <section className="trust border-y border-[#EFE6DF] bg-[#F8F3EF] py-3.5 px-4 text-xs text-[#594E48]">
          <div className="max-w-7xl mx-auto flex flex-wrap justify-around gap-4 text-center">
            <span>✦ Reliable delivery across Bangladesh</span>
            <span>✦ Verified Advance Payment Protection</span>
            <span>✦ Customer care</span>
          </div>
        </section>
      )}

      <section className="max-w-7xl mx-auto px-4 md:px-8 pt-12 pb-4">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 text-center">
          {DEFAULT_CATEGORIES.map((cat) => (
            <button
              type="button"
              key={cat.name}
              onClick={() => {
                setFilter(cat.filterKey);
                document
                  .getElementById("shop")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="group flex flex-col items-center gap-2 cursor-pointer"
            >
              <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-[#F5EAE7] group-hover:bg-[#EAD8D3] border border-[#EBDAD5] flex items-center justify-center text-[#7E5757] transition">
                <span className="text-lg font-serif">{cat.name.slice(0, 1)}</span>
              </div>
              <span className="text-xs md:text-sm font-medium text-[#2E2724] group-hover:text-[#9E6B6B]">
                {cat.name}
              </span>
              <span className="text-[11px] text-[#8C7D74]">Shop Now →</span>
            </button>
          ))}
        </div>
      </section>

      <section id="shop" className="shop max-w-7xl mx-auto px-4 md:px-8 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <div>
            <small className="text-[11px] uppercase tracking-[0.2em] text-[#8A6A62] font-semibold">
              PUBLISHED COLLECTION
            </small>
            <h2 className="mt-1 font-serif text-3xl md:text-4xl text-[#26211F]">
              Latest <i className="italic font-normal">Styles.</i>
            </h2>
          </div>

          <div className="tools flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {["All", "Women", "Men"].map((x) => (
                <button
                  type="button"
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                    filter === x
                      ? "active bg-[#9E6B6B] text-white"
                      : "bg-[#F4ECE7] text-[#4B413C] hover:bg-[#EAE0D9]"
                  }`}
                  onClick={() => setFilter(x)}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </div>
            <input
              placeholder="Search products or SKU"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-4 py-1.5 rounded-full border border-[#DFD1C7] bg-white text-xs w-52 focus:outline-none focus:border-[#9E6B6B]"
            />
          </div>
        </div>

        {loadingStore ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-white rounded-2xl border border-[#EFE6DF] overflow-hidden animate-pulse"
              >
                <div className="aspect-[3/4] bg-[#F2EAE4]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-20 bg-[#F2EAE4] rounded" />
                  <div className="h-4 w-3/4 bg-[#F2EAE4] rounded" />
                  <div className="h-4 w-24 bg-[#F2EAE4] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#EFE6DF] py-14 px-6 text-center">
            <p className="font-serif text-xl text-[#26211F]">
              কোনো পাবলিক প্রোডাক্ট পাওয়া যায়নি
            </p>
            <p className="text-xs text-[#7E7068] mt-1.5">
              অ্যাডমিন প্যানেল থেকে প্রোডাক্ট যোগ করে Visible/Active করলে এখানে
              দেখাবে।
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {shown.map((p) => {
              const sel = getProductSelection(p);
              const isOut = p.stock <= 0;
              const isWished = wishlist.includes(p.id);
              const stats = getProductRatingStats(p.id);
              const discountPct =
                p.compare_at_price && p.compare_at_price > p.price
                  ? Math.round(
                      ((p.compare_at_price - p.price) / p.compare_at_price) *
                        100
                    )
                  : null;
              const imgSrc = withCacheBust(
                p.image_urls?.[0] || "",
                dataVersion
              );

              return (
                <article
                  key={p.id}
                  className="group bg-white rounded-2xl border border-[#EFE6DF] overflow-hidden flex flex-col justify-between transition hover:shadow-md"
                >
                  <div>
                    <div className="relative aspect-[3/4] bg-[#F7F2EE] overflow-hidden flex items-center justify-center">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      ) : (
                        <span className="text-xs text-[#8C7D74]">No Image</span>
                      )}
                      {discountPct && (
                        <span className="absolute top-3 left-3 bg-[#9E6B6B] text-white text-[11px] font-semibold px-2.5 py-1 rounded-full">
                          -{discountPct}%
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        aria-label="Wishlist"
                        className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center text-sm shadow-sm cursor-pointer"
                      >
                        {isWished ? "❤️" : "🤍"}
                      </button>
                    </div>

                    <div className="p-4">
                      <small className="block text-[11px] text-[#8C7D74]">
                        {p.gender} · {p.category} ·{" "}
                        <span className="opacity-80">{p.sku}</span>
                      </small>
                      <h3 className="mt-1 font-serif text-base font-medium text-[#26211F] line-clamp-1">
                        {p.name}
                      </h3>

                      <div className="mt-1.5 flex items-center gap-2">
                        <b className="text-sm font-bold text-[#26211F]">
                          ৳{Number(p.price).toLocaleString("en-BD")}
                        </b>
                        {p.compare_at_price && p.compare_at_price > p.price ? (
                          <span className="compare-price text-xs text-[#9C8E85] line-through">
                            ৳
                            {Number(p.compare_at_price).toLocaleString("en-BD")}
                          </span>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenReviewModal(p)}
                        className="mt-1.5 flex items-center gap-1.5 text-xs text-[#6E6058] hover:text-[#9E6B6B] cursor-pointer"
                      >
                        <span className="text-[#D49B35]">
                          {stats.count > 0
                            ? `${"★".repeat(Math.round(stats.avg))}${"☆".repeat(
                                5 - Math.round(stats.avg)
                              )}`
                            : "☆☆☆☆☆"}
                        </span>
                        <span>
                          (
                          {stats.count > 0
                            ? `${stats.avg} · ${stats.count}`
                            : "Rate & Review"}
                          )
                        </span>
                      </button>

                      {p.colors && p.colors.length > 0 && (
                        <div className="mt-2.5 flex items-center gap-1.5">
                          {p.colors.map((clr) => (
                            <button
                              type="button"
                              key={clr}
                              title={clr}
                              onClick={() =>
                                setSelectedVariants((prev) => ({
                                  ...prev,
                                  [p.id]: { ...sel, color: clr },
                                }))
                              }
                              className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                                sel.color === clr
                                  ? "ring-2 ring-offset-1 ring-[#9E6B6B]"
                                  : "border-[#D5C9C0]"
                              }`}
                              style={{
                                backgroundColor: colorDotMap[clr] || "#C8B8AD",
                              }}
                            />
                          ))}
                        </div>
                      )}

                      <div className="variant-pills mt-3 flex flex-wrap gap-1.5">
                        {(p.sizes || []).map((sz) => (
                          <button
                            type="button"
                            key={sz}
                            className={`variant-pill px-2.5 py-1 rounded-md text-[11px] border transition cursor-pointer ${
                              sel.size === sz
                                ? "selected bg-[#26211F] text-white border-[#26211F]"
                                : "bg-[#FAF6F3] text-[#4B413C] border-[#E6DBD3]"
                            }`}
                            onClick={() =>
                              setSelectedVariants((prev) => ({
                                ...prev,
                                [p.id]: { ...sel, size: sz },
                              }))
                            }
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => addToBag(p)}
                      className={`w-full py-2.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        isOut
                          ? "bg-gray-200 text-gray-500 opacity-60 cursor-not-allowed"
                          : "bg-[#F5EAE7] hover:bg-[#9E6B6B] text-[#26211F] hover:text-white"
                      }`}
                    >
                      {isOut ? "Out of Stock" : "Add to bag +"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {discountBanner.is_active && discountBanner.media_url && (
        <section
          id="special-offer"
          className="max-w-7xl mx-auto px-4 md:px-8 pb-12"
        >
          <div className="rounded-3xl overflow-hidden bg-[#F5ECE8] border border-[#EADAD3] grid grid-cols-1 md:grid-cols-2 items-center">
            <div className="p-8 md:p-12">
              <span className="text-[11px] uppercase tracking-[0.22em] text-[#9E6B6B] font-semibold">
                {discountBanner.subtitle || "SPECIAL OFFER"}
              </span>
              <h2 className="mt-2 font-serif text-3xl md:text-5xl text-[#26211F]">
                {discountBanner.title || "Up to 50% Off"}
              </h2>
              <p className="mt-3 text-sm text-[#594E48] leading-relaxed">
                {discountBanner.description}
              </p>
              <a
                href={discountBanner.button_link || "#shop"}
                className="mt-6 inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition"
              >
                {discountBanner.button_text || "Shop Sale"} →
              </a>
            </div>
            <div className="h-64 md:h-80 w-full overflow-hidden">
              {discountBanner.media_type === "video" ? (
                <video
                  key={withCacheBust(discountBanner.media_url, dataVersion)}
                  src={withCacheBust(discountBanner.media_url, dataVersion)}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={withCacheBust(discountBanner.media_url, dataVersion)}
                  alt={discountBanner.title || "Special Offer"}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          </div>
        </section>
      )}

      {settings.showStorySection && (
        <section className="story bg-[#F5F0EC] border-t border-[#EAE0D8] py-14 px-6 text-center">
          <div className="max-w-2xl mx-auto">
            <small className="text-[11px] uppercase tracking-[0.2em] text-[#8A6A62] font-semibold">
              {settings.storyBadge}
            </small>
            <h2 className="mt-2 font-serif text-3xl md:text-4xl text-[#26211F]">
              {settings.storyTitleLine1}{" "}
              <i className="italic font-normal">{settings.storyTitleItalic}</i>
            </h2>
            <p className="mt-3 text-sm text-[#594E48] leading-relaxed">
              {settings.storyDescription}
            </p>
          </div>
        </section>
      )}

      <footer className="bg-[#FCF9F7] border-t border-[#EFE6DF] pt-10 pb-8 px-4 md:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-8 border-b border-[#EFE6DF] text-xs text-[#594E48]">
            <div>
              <strong className="block text-[#26211F]">
                Reliable Bangladesh Delivery
              </strong>
              <span>Fast courier dispatch</span>
            </div>
            <div>
              <strong className="block text-[#26211F]">Secure Advance</strong>
              <span>Verified mobile banking</span>
            </div>
            <div>
              <strong className="block text-[#26211F]">Easy Exchange</strong>
              <span>Size &amp; fit assistance</span>
            </div>
            <div>
              <strong className="block text-[#26211F]">24/7 Support</strong>
              <span>Direct WhatsApp &amp; phone</span>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6E6058]">
            <div>
              <b className="text-sm text-[#26211F] block">
                {settings.siteName} {settings.siteSubName}
              </b>
              <p className="mt-1">{settings.footerTagline}</p>
            </div>
            <div className="text-left sm:text-right">
              <p>About · Contact · Privacy · Shipping · Returns</p>
              <small className="block mt-1 opacity-75">
                © 2026 {settings.siteName} {settings.siteSubName}
              </small>
            </div>
          </div>
        </div>
      </footer>

      <a
        className="whatsapp-float fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-full bg-[#25D366] hover:bg-[#1EB958] text-white text-xs font-semibold shadow-lg transition"
        href={`https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(
          `আসসালামু আলাইকুম ${settings.siteName} ${settings.siteSubName}, আমি একটি অর্ডার সম্পর্কে জানতে চাই।`
        )}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        💬 WhatsApp Support
      </a>

      {profileModalOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setProfileModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#EFE6DF] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3.5">
              <div>
                <h2 className="font-serif text-xl text-[#26211F]">
                  {currentUser ? "My Account & Profile" : "Customer Profile"}
                </h2>
                <p className="text-[11px] text-[#8C7D74]">
                  {currentUser
                    ? "প্রোফাইল, ঠিকানা, নোটিফিকেশন এবং অর্ডার ট্র্যাকিং পরিচালনা করুন"
                    : "আগে প্রোফাইল তৈরি করুন, তারপর সহজেই অর্ডার ও রিভিউ দিন"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5EFEA] hover:bg-[#EAE0D9] text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {currentUser ? (
              <div className="mt-4">
                <div className="flex items-center gap-3.5 bg-[#FAF6F3] p-3.5 rounded-2xl border border-[#EFE6DF] mb-4">
                  <img
                    src={
                      editAvatarUrl || currentUser.avatar_url
                        ? withCacheBust(
                            editAvatarUrl || currentUser.avatar_url || "",
                            dataVersion
                          )
                        : "https://ui-avatars.com/api/?name=" +
                          encodeURIComponent(currentUser.full_name) +
                          "&background=F5EAE7&color=26211F"
                    }
                    alt={currentUser.full_name}
                    style={{
                      width: "56px",
                      height: "56px",
                      minWidth: "56px",
                      minHeight: "56px",
                      maxWidth: "56px",
                      maxHeight: "56px",
                      objectFit: "cover",
                      borderRadius: "9999px",
                      border: "1px solid #E5D8CE",
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-serif text-base font-medium text-[#26211F] truncate">
                      {currentUser.full_name}
                    </div>
                    <div className="text-xs text-[#6E6058] truncate">
                      {currentUser.email}
                    </div>
                    <div className="text-[11px] text-[#8C7D74]">
                      {currentUser.phone} · Saved Items: {wishlist.length}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-4 bg-[#F7F2EE] p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setProfileTab("details")}
                    className={`py-2 px-2 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                      profileTab === "details"
                        ? "bg-white text-[#26211F] shadow-sm"
                        : "text-[#6E6058] hover:text-[#26211F]"
                    }`}
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileTab("orders")}
                    className={`py-2 px-2 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                      profileTab === "orders"
                        ? "bg-white text-[#26211F] shadow-sm"
                        : "text-[#6E6058] hover:text-[#26211F]"
                    }`}
                  >
                    Orders ({customerOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileTab("addresses")}
                    className={`py-2 px-2 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                      profileTab === "addresses"
                        ? "bg-white text-[#26211F] shadow-sm"
                        : "text-[#6E6058] hover:text-[#26211F]"
                    }`}
                  >
                    Addresses
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileTab("notifications")}
                    className={`py-2 px-2 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                      profileTab === "notifications"
                        ? "bg-white text-[#26211F] shadow-sm"
                        : "text-[#6E6058] hover:text-[#26211F]"
                    }`}
                  >
                    Alerts
                  </button>
                </div>

                {profileTab === "details" && (
                  <form onSubmit={handleProfileSave} className="space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF6F3] p-3 rounded-xl border border-[#EFE6DF]">
                      <div>
                        <span className="block text-xs font-semibold text-[#26211F]">
                          প্রোফাইল ছবি পরিবর্তন করুন
                        </span>
                        <span className="text-[11px] text-[#8C7D74]">
                          {uploadingAvatar
                            ? "ছবি আপলোড হচ্ছে..."
                            : "JPG, PNG বা WebP ফাইল সিলেক্ট করুন"}
                        </span>
                      </div>
                      <label className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD1C7] hover:bg-[#F5EAE7] text-xs font-medium cursor-pointer">
                        Choose Photo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          পূর্ণ নাম *
                        </label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          মোবাইল নম্বর *
                        </label>
                        <input
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        ডিফল্ট ডেলিভারি ঠিকানা
                      </label>
                      <textarea
                        rows={2}
                        placeholder="বাসা/হোল্ডিং, রোড, এলাকা, জেলা"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        পাসওয়ার্ড পরিবর্তন (ঐচ্ছিক)
                      </label>
                      <input
                        type="text"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>

                    {authMessage && (
                      <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl font-medium">
                        {authMessage}
                      </p>
                    )}
                    {authError && (
                      <p className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl font-medium">
                        {authError}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2.5 pt-1">
                      <button
                        type="submit"
                        className="flex-1 py-2.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition cursor-pointer"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="px-4 py-2.5 rounded-full border border-[#DFD1C7] text-xs font-medium text-[#594E48] hover:bg-[#FAF6F3] transition cursor-pointer"
                      >
                        Logout
                      </button>
                    </div>
                  </form>
                )}

                {profileTab === "orders" && (
                  <CustomerOrdersTracker
                    orders={customerOrders}
                    loading={loadingOrders}
                  />
                )}

                {profileTab === "addresses" && (
                  <MultipleAddressBook
                    customerId={currentUser.id}
                    defaultName={currentUser.full_name}
                    defaultPhone={currentUser.phone}
                    onSelectAddress={(picked) => {
                      setAddress(picked);
                      setEditAddress(picked);
                    }}
                  />
                )}

                {profileTab === "notifications" && (
                  <CustomerNotificationsList customerId={currentUser.id} />
                )}
              </div>
            ) : (
              <div className="mt-4">
                {authMessage && (
                  <p className="mb-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl font-medium">
                    {authMessage}
                  </p>
                )}

                <div className="flex gap-2 mb-4 bg-[#F7F2EE] p-1 rounded-full">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setAuthError("");
                      setAuthMessage("");
                    }}
                    className={`flex-1 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      authMode === "register"
                        ? "bg-[#9E6B6B] text-white"
                        : "text-[#4B413C] hover:text-[#26211F]"
                    }`}
                  >
                    Create Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError("");
                      setAuthMessage("");
                    }}
                    className={`flex-1 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      authMode === "login"
                        ? "bg-[#9E6B6B] text-white"
                        : "text-[#4B413C] hover:text-[#26211F]"
                    }`}
                  >
                    Login
                  </button>
                </div>

                {authMode === "login" ? (
                  <form onSubmit={handleCustomerLogin} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Email বা Phone Number
                      </label>
                      <input
                        required
                        type="text"
                        placeholder="email@example.com অথবা 01XXXXXXXXX"
                        value={authIdentifier}
                        onChange={(e) => setAuthIdentifier(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Password
                      </label>
                      <input
                        required
                        type="password"
                        placeholder="••••••••"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD1C7] text-sm focus:outline-none focus:border-[#9E6B6B]"
                      />
                    </div>
                    {authError && (
                      <p className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                        {authError}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Login to Profile
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleCustomerRegister} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          পূর্ণ নাম *
                        </label>
                        <input
                          required
                          type="text"
                          placeholder="আপনার নাম"
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4B413C] mb-1">
                          Phone Number *
                        </label>
                        <input
                          required
                          type="tel"
                          placeholder="01XXXXXXXXX"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Email *
                      </label>
                      <input
                        required
                        type="email"
                        placeholder="name@example.com"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        ডেলিভারি ঠিকানা (ঐচ্ছিক)
                      </label>
                      <input
                        type="text"
                        placeholder="বাসা/রোড/এলাকা"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4B413C] mb-1">
                        Password *
                      </label>
                      <input
                        required
                        type="password"
                        placeholder="পাসওয়ার্ড দিন"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#DFD1C7] text-sm"
                      />
                    </div>
                    {authError && (
                      <p className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                        {authError}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Create Profile &amp; Continue
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {reviewModalProduct && (
        <div
          className="modal-backdrop fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setReviewModalProduct(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#EFE6DF] max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3">
              <div>
                <h3 className="font-serif text-lg text-[#26211F]">
                  {reviewModalProduct.name}
                </h3>
                <p className="text-xs text-[#8C7D74]">
                  Customer Ratings &amp; Reviews
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalProduct(null)}
                className="w-8 h-8 rounded-full bg-[#F5EFEA] text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  রেটিং সিলেক্ট করুন (1 to 5 Stars)
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      onClick={() => setRatingInput(star)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        ratingInput >= star
                          ? "bg-[#FDF3E2] border-[#E7C27D] text-[#B87B14]"
                          : "bg-white border-[#E5D8CE] text-[#8C7D74]"
                      }`}
                    >
                      {star} ★
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  আপনার কমেন্ট
                </label>
                <textarea
                  rows={2}
                  placeholder="প্রোডাক্টটির কোয়ালিটি বা ফিটিং সম্পর্কে লিখুন..."
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                />
              </div>

              {reviewMessage && (
                <p className="text-xs text-[#9E6B6B] font-medium">
                  {reviewMessage}
                </p>
              )}

              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold cursor-pointer"
              >
                Submit Rating &amp; Comment
              </button>
            </form>

            <div className="mt-5 border-t border-[#EFE6DF] pt-4 space-y-3">
              {getProductRatingStats(reviewModalProduct.id).list.length === 0 ? (
                <p className="text-xs text-[#8C7D74]">
                  এখনো কোনো রিভিউ দেওয়া হয়নি। আপনি প্রথম রিভিউ দিন!
                </p>
              ) : (
                getProductRatingStats(reviewModalProduct.id).list.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-xl bg-[#FAF6F3] border border-[#EFE6DF] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-[#26211F]">
                        {rev.customer_name}
                      </strong>
                      <span className="text-[#D49B35] font-semibold">
                        {"★".repeat(rev.rating)} ({rev.rating}/5)
                      </span>
                    </div>
                    <div className="text-[11px] text-[#7E7068]">
                      {rev.customer_email} · {rev.customer_phone}
                    </div>
                    {rev.comment && (
                      <p className="text-[#3E3530] pt-1">{rev.comment}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {checkoutOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-50 bg-black/45 flex justify-end"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="drawer-panel bg-white w-full max-w-md h-full overflow-y-auto p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid #e8eeee",
                  paddingBottom: 14,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 20 }}>
                  Shopping Bag &amp; Checkout
                </h2>
                <button
                  onClick={() => setCheckoutOpen(false)}
                  style={{
                    border: 0,
                    background: "#eef2f0",
                    borderRadius: "50%",
                    width: 32,
                    height: 32,
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>

              {orderSuccess ? (
                <div
                  style={{
                    background: "#eef8f2",
                    border: "1px solid #b6e2c8",
                    padding: 20,
                    borderRadius: 16,
                    marginTop: 20,
                  }}
                >
                  <h3 style={{ margin: "0 0 8px", color: "#155724" }}>
                    ✅ অর্ডার সফলভাবে জমা হয়েছে!
                  </h3>
                  <p style={{ fontSize: 13, margin: "6px 0" }}>
                    <strong>Order Number:</strong> {orderSuccess.orderNumber}
                  </p>
                  <p style={{ fontSize: 13, margin: "6px 0" }}>
                    <strong>মোট বিল:</strong> ৳{orderSuccess.total} |{" "}
                    <strong>অগ্রিম জমা:</strong> ৳{orderSuccess.advance}
                  </p>
                  <p style={{ fontSize: 12, color: "#4d6358", lineHeight: 1.6 }}>
                    আমাদের Admin আপনার Transaction ID যাচাই করে শীঘ্রই অর্ডার
                    Confirm করবেন।
                  </p>
                  <button
                    className="button mt-3 px-5 py-2.5 rounded-full bg-[#9E6B6B] text-white text-xs font-semibold cursor-pointer"
                    onClick={() => {
                      setOrderSuccess(null);
                      setCheckoutOpen(false);
                    }}
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <p
                  style={{
                    color: "#718087",
                    marginTop: 30,
                    textAlign: "center",
                  }}
                >
                  আপনার ব্যাগ বর্তমানে খালি। শপ থেকে পছন্দের প্রোডাক্ট যোগ করুন।
                </p>
              ) : (
                <form onSubmit={handleOrderSubmit} style={{ marginTop: 16 }}>
                  <div
                    style={{
                      maxHeight: 180,
                      overflowY: "auto",
                      marginBottom: 14,
                    }}
                  >
                    {cart.map((item, idx) => (
                      <div
                        key={`${item.productId}-${item.size}-${item.color}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "8px 0",
                          borderBottom: "1px solid #f0f4f3",
                          fontSize: 13,
                        }}
                      >
                        <div>
                          <strong>{item.name}</strong>
                          <div style={{ fontSize: 11, color: "#718087" }}>
                            Size: {item.size} · Color: {item.color} · ৳
                            {item.price}
                          </div>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => updateQty(idx, -1)}
                            style={{
                              border: "1px solid #ddd",
                              background: "#fff",
                              borderRadius: 6,
                              width: 24,
                              height: 24,
                              cursor: "pointer",
                            }}
                          >
                            -
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(idx, 1)}
                            style={{
                              border: "1px solid #ddd",
                              background: "#fff",
                              borderRadius: 6,
                              width: 24,
                              height: 24,
                              cursor: "pointer",
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      কাস্টমারের নাম *
                    </label>
                    <input
                      required
                      placeholder="আপনার পূর্ণ নাম লিখুন"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                    />
                  </div>
                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      মোবাইল নম্বর *
                    </label>
                    <input
                      required
                      placeholder="01XXXXXXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                    />
                  </div>
                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      ডেলিভারি এলাকা *
                    </label>
                    <select
                      value={deliveryZone}
                      onChange={(e) =>
                        setDeliveryZone(e.target.value as "inside" | "outside")
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                    >
                      <option value="inside">
                        ঢাকার ভিতরে (৳{settings.deliveryFeeInsideDhaka})
                      </option>
                      <option value="outside">
                        ঢাকার বাইরে (৳{settings.deliveryFeeOutsideDhaka})
                      </option>
                    </select>
                  </div>
                  <div className="form-field mb-3">
                    <label className="block text-xs font-medium mb-1">
                      পূর্ণ ডেলিভারি ঠিকানা *
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder="বাসা নং, রোড, এলাকা, জেলা"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm"
                    />
                  </div>

                  <div
                    className="advance-box"
                    style={{
                      background: "#FFF9EE",
                      border: "1px solid #F2DCAA",
                      padding: 14,
                      borderRadius: 12,
                      fontSize: 12,
                      marginBottom: 14,
                    }}
                  >
                    <strong
                      style={{
                        color: "#8a5300",
                        display: "block",
                        marginBottom: 4,
                      }}
                    >
                      ⚠️ Advance Payment বাধ্যতামূলক (No Cash on Delivery)
                    </strong>
                    <span>{settings.advancePaymentNote}</span>
                    <div
                      style={{
                        marginTop: 8,
                        fontWeight: 700,
                        color: "#203746",
                      }}
                    >
                      নির্ধারিত অগ্রিম পেমেন্ট: ৳{requiredAdvance} (বাকি ৳
                      {grandTotal - requiredAdvance} ডেলিভারির সময়)
                    </div>

                    <div className="payment-tabs flex gap-2 my-2.5">
                      {(["bKash", "Nagad", "Rocket"] as const).map((m) => (
                        <button
                          type="button"
                          key={m}
                          className={`payment-tab px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            paymentMethod === m
                              ? "active bg-[#9E6B6B] text-white border-[#9E6B6B]"
                              : "bg-white text-[#26211F] border-[#E5D8CE]"
                          }`}
                          onClick={() => setPaymentMethod(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <div
                      style={{
                        background: "#fff",
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: "1px dashed #d5b482",
                        marginBottom: 10,
                      }}
                    >
                      <strong>{paymentMethod} Personal/Merchant Number:</strong>{" "}
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          color: "#d82a6b",
                        }}
                      >
                        {getMerchantNumber()}
                      </span>
                    </div>

                    <div className="form-field mb-2.5">
                      <label className="block text-xs font-medium mb-1">
                        যে নম্বর থেকে {paymentMethod} করেছেন *
                      </label>
                      <input
                        required
                        placeholder="01XXXXXXXXX"
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                      />
                    </div>
                    <div className="form-field" style={{ marginBottom: 0 }}>
                      <label className="block text-xs font-medium mb-1">
                        {paymentMethod} Transaction ID (TrxID) *
                      </label>
                      <input
                        required
                        placeholder="যেমন: 9H7K2L5M8P"
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#DFD1C7] text-sm bg-white"
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: 13,
                      borderTop: "1px solid #e8eeee",
                      paddingTop: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <span>Subtotal:</span>
                      <span>৳{subtotal}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <span>Delivery Fee:</span>
                      <span>৳{deliveryFee}</span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontWeight: 700,
                        fontSize: 15,
                      }}
                    >
                      <span>Grand Total:</span>
                      <span>৳{grandTotal}</span>
                    </div>
                  </div>

                  {orderError && (
                    <p
                      style={{
                        color: "#c0392b",
                        fontSize: 12,
                        marginTop: 8,
                      }}
                    >
                      {orderError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="button w-full py-3 rounded-full bg-[#9E6B6B] hover:bg-[#875656] text-white text-xs font-semibold cursor-pointer"
                    style={{ textAlign: "center", marginTop: 12 }}
                  >
                    {submitting
                      ? "অর্ডার প্রসেস হচ্ছে..."
                      : `অগ্রিম ৳${requiredAdvance} পরিশোধ সাপেক্ষে অর্ডার সম্পন্ন করুন`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
