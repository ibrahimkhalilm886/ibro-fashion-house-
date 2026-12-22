"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [whatsappNumber, setWhatsappNumber] = useState(
    profile.whatsapp_number || profile.phone || ""
  );
  const [address, setAddress] = useState(profile.address || "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url || "");
  const [whatsappVerified, setWhatsappVerified] = useState(
    Boolean(profile.whatsapp_verified)
  );

  // Phone / WhatsApp OTP verification state
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpTarget, setOtpTarget] = useState<"whatsapp" | "phone">("whatsapp");
  const [otpCode, setOtpCode] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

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
    setWhatsappVerified(Boolean(profile.whatsapp_verified));
  }, [profile]);

  function openEditMode() {
    setIsEditing(true);
    setErr("");
    setTimeout(() => nameInputRef.current?.focus(), 40);
  }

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
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.url) {
        const sep = String(data.url).includes("?") ? "&" : "?";
        setAvatarUrl(`${data.url}${sep}v=${Date.now()}`);
        setIsEditing(true);
        setMsg("✅ প্রোফাইল ছবি আপলোড হয়েছে। সেভ করতে Save Changes চাপুন।");
        return;
      }

      setErr(data.error || "ছবি আপলোড ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।");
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

      const cleanPhone = phone.trim() || profile.phone;
      const cleanWa = (whatsappNumber || cleanPhone).trim();
      const phoneChanged = cleanPhone !== (profile.phone || "").trim();
      const waChanged = cleanWa !== (profile.whatsapp_number || profile.phone || "").trim();

      const safeAvatar =
        avatarUrl && !avatarUrl.startsWith("data:") ? avatarUrl.trim() : null;

      const payload: Record<string, unknown> = {
        full_name: fullName.trim() || profile.full_name,
        phone: cleanPhone,
        whatsapp_number: cleanWa || null,
        address: address.trim() || null,
        avatar_url: safeAvatar,
      };

      if (phoneChanged || waChanged) {
        payload.whatsapp_verified = false;
      }

      const { error } = await supabase
        .from("customer_profiles")
        .update(payload)
        .eq("id", profile.id);

      if (error) {
        setErr(error.message);
        return;
      }

      const nextWaVerified = phoneChanged || waChanged ? false : whatsappVerified;
      setWhatsappVerified(nextWaVerified);

      const updated: CustomerProfileData = {
        ...profile,
        full_name: String(payload.full_name),
        phone: cleanPhone,
        whatsapp_number: cleanWa || null,
        address: address.trim() || null,
        avatar_url: safeAvatar,
        whatsapp_verified: nextWaVerified,
      };

      onUpdated?.(updated);
      setIsEditing(false);
      setMsg(
        phoneChanged || waChanged
          ? "✅ তথ্য সেভ হয়েছে। নতুন নম্বরটি OTP দিয়ে ভেরিফাই করুন।"
          : "✅ প্রোফাইল তথ্য দ্রুত সংরক্ষণ করা হয়েছে।"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSendPhoneOtp(target: "whatsapp" | "phone") {
    const numberToVerify = (target === "whatsapp" ? whatsappNumber : phone).trim();
    if (!numberToVerify) {
      setErr("আগে মোবাইল বা WhatsApp নম্বর লিখুন।");
      return;
    }

    setOtpTarget(target);
    setSendingOtp(true);
    setErr("");
    setMsg("");

    try {
      const res = await fetch("/api/auth/send-phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: profile.id,
          phone: numberToVerify,
          channel: target,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || "OTP পাঠানো যায়নি।");
        return;
      }
      setOtpOpen(true);
      setOtpCode("");
      setMsg(`📩 ${numberToVerify} নম্বরে OTP পাঠানো হয়েছে।`);
    } catch {
      setErr("OTP পাঠাতে নেটওয়ার্ক সমস্যা হয়েছে।");
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerifyPhoneOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanOtp = otpCode.replace(/\D/g, "").trim();
    const numberToVerify = (otpTarget === "whatsapp" ? whatsappNumber : phone).trim();

    if (!/^\d{4,8}$/.test(cleanOtp)) {
      setErr("সঠিক OTP কোড দিন।");
      return;
    }

    setVerifyingOtp(true);
    setErr("");
    setMsg("");

    try {
      const res = await fetch("/api/auth/verify-phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: profile.id,
          phone: numberToVerify,
          channel: otpTarget,
          code: cleanOtp,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || "OTP ভেরিফাই করা যায়নি।");
        return;
      }

      setWhatsappVerified(true);
      setOtpOpen(false);
      setOtpCode("");
      onUpdated?.({
        ...profile,
        phone: otpTarget === "phone" ? numberToVerify : profile.phone,
        whatsapp_number: numberToVerify,
        whatsapp_verified: true,
      });
      setMsg("✅ নম্বর সফলভাবে ভেরিফাই হয়েছে।");
    } catch {
      setErr("OTP যাচাই করতে সমস্যা হয়েছে।");
    } finally {
      setVerifyingOtp(false);
    }
  }

  const fallbackAvatar =
    "https://ui-avatars.com/api/?name=" +
    encodeURIComponent(fullName || profile.full_name || "Customer") +
    "&background=FAF7F2&color=0F2537";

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
            className="h-16 w-16 rounded-full border-2 border-[#D4AF37] bg-[#FAF7F2] object-cover"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[#0F2537]">
                {fullName || profile.full_name}
              </h2>
              <button
                type="button"
                onClick={openEditMode}
                title="Edit Profile"
                aria-label="Edit Profile"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E2D4B7] bg-[#FAF7F2] text-xs text-[#0F2537] transition hover:border-[#D4AF37] hover:bg-[#FFF8E7]"
              >
                ✏️
              </button>
            </div>
            <p className="text-xs text-[#5A6F78]">{profile.email}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full border border-[#E2D4B7] bg-[#FAF7F2] px-2.5 py-0.5 text-[#0F2537]">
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
                  whatsappVerified
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                Number: {whatsappVerified ? "Verified" : "Unverified"}
              </span>
              {!whatsappVerified ? (
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={() => void handleSendPhoneOtp("whatsapp")}
                  className="rounded-full border border-[#D4AF37] bg-[#FFF9EC] px-2.5 py-0.5 text-[11px] font-bold text-[#0F2537] hover:bg-[#F7E8C3]"
                >
                  {sendingOtp ? "Sending..." : "Verify Number"}
                </button>
              ) : null}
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

      {otpOpen ? (
        <form
          onSubmit={handleVerifyPhoneOtp}
          className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] p-3"
        >
          <span className="text-xs font-semibold text-[#0F2537]">
            {otpTarget === "whatsapp" ? "WhatsApp" : "Mobile"} OTP:
          </span>
          <input
            inputMode="numeric"
            maxLength={8}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
            placeholder="4–8 digit code"
            className="w-36 rounded-lg border border-[#D8CEBE] bg-white px-2.5 py-1.5 text-xs font-bold tracking-widest"
          />
          <button
            type="submit"
            disabled={verifyingOtp}
            className="rounded-full border border-[#D4AF37] bg-white px-4 py-1.5 text-xs font-bold text-[#0F2537] hover:bg-[#FFF9EC]"
          >
            {verifyingOtp ? "Verifying..." : "Verify OTP"}
          </button>
          <button
            type="button"
            onClick={() => setOtpOpen(false)}
            className="text-xs font-semibold text-[#5A6F78] underline"
          >
            Cancel
          </button>
        </form>
      ) : null}

      <form onSubmit={handleSave} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">
          Full Name
          <input
            ref={nameInputRef}
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setIsEditing(true);
            }}
            className="mt-1 w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="text-xs font-semibold">
          Mobile Number
          <input
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setIsEditing(true);
            }}
            className="mt-1 w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="text-xs font-semibold">
          WhatsApp Number
          <input
            value={whatsappNumber}
            onChange={(e) => {
              setWhatsappNumber(e.target.value);
              setIsEditing(true);
            }}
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
            onChange={(e) => {
              setAddress(e.target.value);
              setIsEditing(true);
            }}
            className="mt-1 w-full rounded-xl border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm font-normal"
          />
        </label>

        <div className="flex items-center justify-between gap-2 sm:col-span-2">
          <span className="text-[11px] text-[#5A6F78]">
            {isEditing ? "পরিবর্তনগুলো সেভ করতে Save Changes চাপুন।" : "প্রোফাইল আপ-টু-ডেট আছে।"}
          </span>
          <button
            type="submit"
            disabled={saving || uploading}
            className="rounded-full border border-[#D4AF37] bg-white px-5 py-2 text-xs font-bold text-[#0F2537] shadow-sm transition hover:bg-[#FFF9EC] disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default CustomerProfileView;
