"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { buildWhatsAppLink } from "@/lib/auth-guards";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type CustomerProfile = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number: string | null;
  email_verified: boolean;
  whatsapp_verified: boolean;
  account_status: "pending" | "active" | "suspended";
  created_at: string;
};

type CustomerOrder = {
  id: string;
  order_code?: string;
  status: string;
  total_amount?: number;
  created_at: string;
};

export function CustomerProfileView({
  onLogout,
  renderHeaderSlot,
}: {
  onLogout?: () => Promise<void> | void;
  renderHeaderSlot?: (profile: CustomerProfile | null) => React.ReactNode;
}) {
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoading(true);
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user || !active) {
        setLoading(false);
        return;
      }

      const { data: prof } = await supabase
        .from("customer_profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      const { data: ord } = await supabase
        .from("orders")
        .select("*")
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false });

      if (!active) return;
      if (prof) {
        setProfile(prof as CustomerProfile);
        setFullName(prof.full_name || "");
        setPhone(prof.phone || "");
        setWhatsappNumber(prof.whatsapp_number || "");
      }
      setOrders((ord as CustomerOrder[]) || []);
      setLoading(false);
    }
    loadData();
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setFeedback(null);

    const { data, error } = await supabase
      .from("customer_profiles")
      .update({
        full_name: fullName.trim(),
        phone: phone.trim(),
        whatsapp_number: whatsappNumber.trim(),
      })
      .eq("id", profile.id)
      .select()
      .single();

    setSaving(false);
    if (error) {
      setFeedback(error.message || "প্রোফাইল আপডেট করা যায়নি।");
      return;
    }
    setProfile(data as CustomerProfile);
    setFeedback("প্রোফাইল সংরক্ষিত হয়েছে।");
  }

  if (loading) {
    return <div className="py-10 text-center text-sm opacity-75">প্রোফাইল লোড হচ্ছে...</div>;
  }

  if (!profile) {
    return <div className="py-10 text-center text-sm opacity-75">লগইন করা প্রোফাইল পাওয়া যায়নি।</div>;
  }

  const waHref = buildWhatsAppLink(
    profile.whatsapp_number || profile.phone,
    `Hello IBRO Fashion House, I am ${profile.full_name}`
  );

  return (
    <div className="space-y-6">
      {renderHeaderSlot ? renderHeaderSlot(profile) : null}

      {/* বিদ্যমান প্রোফাইল কার্ডের ভেতরে ভেরিফিকেশন ও স্ট্যাটাস ব্যাজ */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{profile.full_name}</h2>
            <p className="text-sm text-neutral-500">{profile.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span
              className={`rounded-full px-3 py-1 ${
                profile.account_status === "active"
                  ? "bg-emerald-100 text-emerald-800"
                  : profile.account_status === "suspended"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-amber-100 text-amber-800"
              }`}
            >
              Account: {profile.account_status}
            </span>
            <span
              className={`rounded-full px-3 py-1 ${
                profile.email_verified
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-neutral-200 text-neutral-700"
              }`}
            >
              Email: {profile.email_verified ? "Verified" : "Unverified"}
            </span>
            <span
              className={`rounded-full px-3 py-1 ${
                profile.whatsapp_verified
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              WhatsApp: {profile.whatsapp_verified ? "Verified" : "Unverified"}
            </span>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className="block text-xs font-medium">
            Full Name
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium">
            Mobile Number
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium">
            WhatsApp Number
            <input
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? "সংরক্ষণ হচ্ছে..." : "Save Profile"}
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-emerald-600/30 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800"
            >
              WhatsApp Chat
            </a>
            {onLogout ? (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="ml-auto rounded-xl border px-4 py-2 text-sm font-medium"
              >
                Logout
              </button>
            ) : null}
          </div>
        </form>

        {feedback ? <p className="mt-3 text-xs text-emerald-700">{feedback}</p> : null}
      </div>

      {/* নিজের অর্ডার লিস্ট (RLS দিয়ে সুরক্ষিত) */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        <h3 className="text-base font-semibold">My Orders ({orders.length})</h3>
        {orders.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">এখনও কোনো অর্ডার নেই।</p>
        ) : (
          <div className="mt-3 divide-y text-sm">
            {orders.map((ord) => (
              <div key={ord.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-medium">{ord.order_code || ord.id.slice(0, 8)}</span>
                  <span className="ml-2 text-xs text-neutral-500">
                    {new Date(ord.created_at).toLocaleDateString("bn-BD")}
                  </span>
                </div>
                <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium">
                  {ord.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
