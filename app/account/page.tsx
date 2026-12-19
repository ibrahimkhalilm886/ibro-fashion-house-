"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseClient } from "@/lib/supabase";

interface CustomerProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  address?: string;
  password_text?: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  total: number;
  order_status: string;
  payment_status: string;
  created_at: string;
  items?: any[];
}

export default function AccountPage() {
  const [user, setUser] = useState<CustomerProfile | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Form states
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ibro_active_customer");
      if (saved) {
        const parsed = JSON.parse(saved) as CustomerProfile;
        setUser(parsed);
        setFullName(parsed.full_name || "");
        setPhone(parsed.phone || "");
        setAddress(parsed.address || "");
        loadOrders(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadOrders = async (profile: CustomerProfile) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/orders?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.orders)) {
          const myOrders = data.orders.filter(
            (o: any) =>
              o.phone === profile.phone ||
              (o.customer_email &&
                o.customer_email.toLowerCase() === profile.email.toLowerCase()) ||
              o.customer_id === profile.id
          );
          setOrders(myOrders);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const supabase = getSupabaseClient();
    if (!supabase) {
      setErr("ডাটাবেজ সংযোগ পাওয়া যায়নি।");
      return;
    }

    if (mode === "register") {
      if (!fullName.trim() || !email.trim() || !phone.trim() || !password.trim()) {
        setErr("সবগুলো তথ্য পূরণ করুন।");
        return;
      }
      const newProfile: CustomerProfile = {
        id:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `cust-${Date.now()}`,
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        address: address.trim(),
        password_text: password,
      };
      const { error } = await supabase
        .from("customer_profiles")
        .upsert(newProfile, { onConflict: "email" });

      if (error) {
        setErr(error.message);
        return;
      }
      localStorage.setItem("ibro_active_customer", JSON.stringify(newProfile));
      setUser(newProfile);
      setMsg("✅ আপনার অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!");
      loadOrders(newProfile);
    } else {
      const idVal = email.trim().toLowerCase();
      const { data, error } = await supabase
        .from("customer_profiles")
        .select("*")
        .or(`email.eq.${idVal},phone.eq.${email.trim()}`)
        .eq("password_text", password)
        .maybeSingle();

      if (error || !data) {
        setErr("ইমেইল/ফোন নম্বর অথবা পাসওয়ার্ড সঠিক নয়।");
        return;
      }
      localStorage.setItem("ibro_active_customer", JSON.stringify(data));
      setUser(data as CustomerProfile);
      setFullName(data.full_name || "");
      setPhone(data.phone || "");
      setAddress(data.address || "");
      setMsg("✅ সফলভাবে লগইন হয়েছে!");
      loadOrders(data as CustomerProfile);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setMsg("");
    setErr("");
    const updated: CustomerProfile = {
      ...user,
      full_name: fullName.trim() || user.full_name,
      phone: phone.trim() || user.phone,
      address: address.trim(),
    };
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase
        .from("customer_profiles")
        .update({
          full_name: updated.full_name,
          phone: updated.phone,
          address: updated.address,
        })
        .eq("id", user.id);
      if (error) {
        setErr(error.message);
        return;
      }
    }
    localStorage.setItem("ibro_active_customer", JSON.stringify(updated));
    setUser(updated);
    setMsg("✅ প্রোফাইল তথ্য আপডেট হয়েছে!");
  };

  const handleLogout = () => {
    localStorage.removeItem("ibro_active_customer");
    setUser(null);
    setOrders([]);
    setMsg("");
    setErr("");
  };

  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#0F2537] px-4 md:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DDD2] pb-4">
          <div>
            <Link
              href="/"
              className="text-xs font-semibold text-[#D4AF37] hover:underline"
            >
              ← Back to Storefront
            </Link>
            <h1 className="font-serif text-3xl font-bold mt-1 text-[#0F2537]">
              My Account
            </h1>
          </div>
          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-semibold cursor-pointer"
            >
              Logout
            </button>
          )}
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            {msg}
          </div>
        )}
        {err && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
            {err}
          </div>
        )}

        {!user ? (
          <div className="max-w-md mx-auto bg-white p-6 md:p-8 rounded-3xl border border-[#EAE3D9] shadow-sm">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[#F5F1EB] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErr("");
                }}
                className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
                  mode === "login"
                    ? "bg-[#0F2537] text-white"
                    : "text-[#0F2537]"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErr("");
                }}
                className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
                  mode === "register"
                    ? "bg-[#0F2537] text-white"
                    : "text-[#0F2537]"
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuth} className="space-y-4">
              {mode === "register" && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Full Name
                  </label>
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD6C7] text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {mode === "login" ? "Email or Phone" : "Email Address"}
                </label>
                <input
                  required
                  type={mode === "login" ? "text" : "email"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@mail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD6C7] text-sm"
                />
              </div>

              {mode === "register" && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Phone Number
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD6C7] text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Password
                </label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD6C7] text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[#0F2537] hover:bg-[#1A3852] text-white text-xs font-bold cursor-pointer"
              >
                {mode === "login" ? "Login to Account" : "Create Account"}
              </button>
            </form>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Profile Info */}
            <form
              onSubmit={handleUpdateProfile}
              className="lg:col-span-5 bg-white p-6 rounded-3xl border border-[#EAE3D9] space-y-4"
            >
              <h2 className="font-serif text-xl font-semibold">
                Profile Information
              </h2>
              <div>
                <label className="block text-xs font-semibold mb-1">Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DFD6C7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  disabled
                  value={user.email}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#EAE3D9] bg-[#F6F3EE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DFD6C7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Delivery Address
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DFD6C7] text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-full bg-[#0F2537] text-white text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </form>

            {/* Order History */}
            <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-[#EAE3D9] space-y-4">
              <h2 className="font-serif text-xl font-semibold">
                My Orders ({orders.length})
              </h2>
              {loading ? (
                <p className="text-xs text-gray-500">Loading orders...</p>
              ) : orders.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">
                  আপনার কোনো অর্ডার পাওয়া যায়নি।
                </p>
              ) : (
                <div className="space-y-3">
                  {orders.map((ord) => (
                    <div
                      key={ord.id || ord.order_number}
                      className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE3D9] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <strong className="text-sm text-[#0F2537]">
                          {ord.order_number}
                        </strong>
                        <p className="text-gray-500 mt-0.5">
                          {new Date(ord.created_at).toLocaleDateString("en-GB")}
                        </p>
                      </div>
                      <div className="text-right">
                        <strong className="block text-sm text-[#0F2537]">
                          ৳{Number(ord.total || 0).toLocaleString("en-BD")}
                        </strong>
                        <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-[#0F2537] text-[#D4AF37] font-semibold text-[10px]">
                          {ord.order_status || "Pending"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
