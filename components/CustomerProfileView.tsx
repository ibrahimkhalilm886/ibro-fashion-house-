"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buildWhatsAppLink } from "@/lib/phone";

function getBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

export interface CustomerProfileData {
  id: string;
  customer_code?: string;
  full_name: string;
  email: string;
  phone: string;
  whatsapp_number?: string | null;
  address?: string | null;
  avatar_url?: string | null;
  email_verified?: boolean;
  whatsapp_verified?: boolean;
  account_status?: "pending" | "active" | "suspended";
  created_at?: string;
}

interface CustomerProfileViewProps {
  profile: CustomerProfileData;
  onUpdated?: (profile: CustomerProfileData) => void;
  onLogout?: () => void;
}

export function CustomerProfileView({
  profile,
  onUpdated,
  onLogout,
}: CustomerProfileViewProps) {
  const supabase = useMemo(() => getBrowserSupabase(), []);

  const [fullName, setFullName] = useState(profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [whatsappNumber, setWhatsappNumber] = useState(
    profile.whatsapp_number || profile.phone || ""
  );
  const [address, setAddress] = useState(profile.address || "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url || "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    setFullName(profile.full_name || "");
    setPhone(profile.phone || "");
    setWhatsappNumber(profile.whatsapp_number || profile.phone || "");
    setAddress(profile.address || "");
    setAvatarUrl(profile.avatar_url || "");
  }, [profile]);

  async function handleAvatarChange(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    setUploading(true);
    setErr("");
    setMsg("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (res.ok && data.url) {
        const sep = String(data.url).includes("?") ? "&" : "?";
        setAvatarUrl(`${data.url}${sep}v=${Date.now()}`);
        setMsg("✅ প্রোফাইল ছবি আপলোড হয়েছে। সেভ করতে Save Changes চাপুন।");
        return;
      }

      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(file);
      });
      setAvatarUrl(base64);
      setMsg("✅ প্রোফাইল ছবি যুক্ত হয়েছে।");
    } catch {
      setErr("ছবি আপলোড করতে সমস্যা হয়েছে।");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr("");
    setMsg("");

    try {
      if (!supabase) {
        setErr("Supabase client কনফিগার করা নেই।");
        return;
      }

      const { data, error } = await supabase
        .from("customer_profiles")
        .update({
          full_name: fullName.trim() || profile.full_name,
          phone: phone.trim() || profile.phone,
          whatsapp_number: (whatsappNumber || phone).trim() || null,
          address: address.trim() || null,
          avatar_url: avatarUrl.trim() || null,
        })
        .eq("id", profile.id)
        .select("*")
        .single();

      if (error) {
        setErr(error.message);
        return;
      }

      const updated = (data as CustomerProfileData) || {
        ...profile,
        full_name: fullName.trim(),
        phone: phone.trim(),
        whatsapp_number: whatsappNumber.trim(),
        address: address.trim(),
        avatar_url: avatarUrl.trim(),
      };

      onUpdated?.(updated);
      setMsg("✅ প্রোফাইল তথ্য সংরক্ষণ করা হয়েছে।");
    } finally {
      setSaving(false);
    }
  }

  const fallbackAvatar =
    "https://ui-avatars.com/api/?name=" +
    encodeURIComponent(fullName || profile.full_name || "Customer") +
    "&background=0F2537&color=D4AF37";

  const waHref = buildWhatsAppLink(
    whatsappNumber || phone || "8801700000000",
    `Hello IBRO Fashion House, Customer: ${profile.email}`
  );

  return (
    <div className="rounded-2xl border border-[#E6DFD3] bg-white p-5 text-[#0F2537] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE9DD] pb-4">
        <div className="flex items-center gap-4">
          <img
            src={avatarUrl || fallbackAvatar}
            alt={fullName || profile.full_name}
            className="h-16 w-16 rounded-full border-2 border-[#D4AF37] object-cover"
          />
          <div>
            <h2 className="text-lg font-bold">{fullName || profile.full_name}</h2>
            <p className="text-xs text-[#5A6F78]">{profile.email}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-[#0F2537] px-2.5 py-0.5 text-[#D4AF37]">
                {profile.account_status || "active"}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 ${
                  profile.email_verified
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                Email: {profile.email_verified ? "Verified" : "Unverified"}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 ${
                  profile.whatsapp_verified
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                WA: {profile.whatsapp_verified ? "Verified" : "Unverified"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800"
          >
            WhatsApp Chat
          </a>
          {onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700"
            >
              Logout
            </button>
          ) : null}
        </div>
      </div>

      {msg ? (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      ) : null}
      {err ? (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {err}
        </div>
      ) : null}

      <form onSubmit={handleSave} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">
          Full Name
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="text-xs font-semibold">
          Mobile Number
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="text-xs font-semibold">
          WhatsApp Number
          <input
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="text-xs font-semibold">
          Avatar Image
          <input
            type="file"
            accept="image/*"
            onChange={(e) => void handleAvatarChange(e.target.files)}
            className="mt-1 block w-full text-xs font-normal"
          />
        </label>

        <label className="text-xs font-semibold sm:col-span-2">
          Delivery Address
          <textarea
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm font-normal"
          />
        </label>

        <div className="sm:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={saving || uploading}
            className="rounded-full bg-[#0F2537] px-5 py-2 text-xs font-bold text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default CustomerProfileView;
