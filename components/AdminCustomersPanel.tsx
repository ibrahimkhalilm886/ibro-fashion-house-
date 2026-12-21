"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buildWhatsAppLink } from "@/lib/phone";

function getBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

type CustomerRow = {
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

type LoginLogRow = {
  id: string;
  customer_id: string | null;
  email: string;
  status: string;
  ip_address: string | null;
  created_at: string;
};

type OrderRow = {
  id: string;
  customer_id: string | null;
  order_code?: string;
  status: string;
  total_amount?: number;
  created_at: string;
};

export function AdminCustomersPanel() {
  const supabase = useMemo(() => getBrowserSupabase(), []);
  const [tab, setTab] = useState<"customers" | "orders" | "logs">("customers");
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [logs, setLogs] = useState<LoginLogRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("all");
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function getAccessToken() {
    if (!supabase) return "";
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || "";
  }

  async function loadAll() {
    setLoading(true);
    setError(null);
    const token = await getAccessToken();
    const res = await fetch("/api/admin/customers", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "অ্যাডমিন ডাটা লোড করা যায়নি।");
      setLoading(false);
      return;
    }
    setCustomers(data.customers || []);
    setLogs(data.login_logs || []);

    if (supabase) {
      const { data: ordData } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      setOrders((ordData as OrderRow[]) || []);
    } else {
      setOrders([]);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, [supabase]);

  async function patchCustomer(id: string, patch: Partial<CustomerRow>) {
    setSavingId(id);
    setError(null);
    const token = await getAccessToken();
    const res = await fetch("/api/admin/customers", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id, ...patch }),
    });
    const data = await res.json();
    setSavingId(null);
    if (!res.ok) {
      setError(data.error || "আপডেট ব্যর্থ হয়েছে।");
      return;
    }
    setCustomers((prev) => prev.map((c) => (c.id === id ? data.customer : c)));
    setEditing(null);
  }

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.full_name?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const filteredOrders = useMemo(() => {
    if (selectedCustomerId === "all") return orders;
    return orders.filter((o) => o.customer_id === selectedCustomerId);
  }, [orders, selectedCustomerId]);

  const filteredLogs = useMemo(() => {
    if (selectedCustomerId === "all") return logs;
    return logs.filter((l) => l.customer_id === selectedCustomerId);
  }, [logs, selectedCustomerId]);

  const stats = useMemo(
    () => ({
      total: customers.length,
      active: customers.filter((c) => c.account_status === "active").length,
      suspended: customers.filter((c) => c.account_status === "suspended").length,
      waVerified: customers.filter((c) => c.whatsapp_verified).length,
    }),
    [customers]
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-neutral-900">
          <p className="text-xs text-neutral-500">Total Customers</p>
          <p className="mt-1 text-2xl font-semibold">{stats.total}</p>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-neutral-900">
          <p className="text-xs text-neutral-500">Active Accounts</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">{stats.active}</p>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-neutral-900">
          <p className="text-xs text-neutral-500">WhatsApp Verified</p>
          <p className="mt-1 text-2xl font-semibold text-sky-700">{stats.waVerified}</p>
        </div>
        <div className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-neutral-900">
          <p className="text-xs text-neutral-500">Suspended</p>
          <p className="mt-1 text-2xl font-semibold text-rose-700">{stats.suspended}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3 shadow-sm dark:bg-neutral-900">
        <div className="flex items-center gap-1.5">
          {(["customers", "orders", "logs"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-medium capitalize ${
                tab === t ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              {t === "customers" ? "Customers" : t === "orders" ? "Customer Orders" : "Login History"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="rounded-xl border px-3 py-1.5 text-xs"
          >
            <option value="all">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name} ({c.phone})
              </option>
            ))}
          </select>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone..."
            className="rounded-xl border px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-xl border px-3 py-1.5 text-xs font-medium"
          >
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border bg-white p-8 text-center text-sm opacity-75">
          লোড হচ্ছে...
        </div>
      ) : tab === "customers" ? (
        <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm dark:bg-neutral-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-neutral-50 text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Phone / WhatsApp</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">WhatsApp</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredCustomers.map((c) => (
                <tr key={c.id} className="hover:bg-neutral-50/70">
                  <td className="px-4 py-3">
                    <div className="font-medium">{c.full_name}</div>
                    <div className="text-xs text-neutral-500">{c.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div>{c.phone}</div>
                    <a
                      href={buildWhatsAppLink(c.whatsapp_number || c.phone)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-700 underline"
                    >
                      WA: {c.whatsapp_number || c.phone}
                    </a>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() => void patchCustomer(c.id, { email_verified: !c.email_verified })}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        c.email_verified ? "bg-emerald-100 text-emerald-800" : "bg-neutral-200 text-neutral-700"
                      }`}
                    >
                      {c.email_verified ? "Verified" : "Unverified"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={savingId === c.id}
                      onClick={() =>
                        void patchCustomer(c.id, { whatsapp_verified: !c.whatsapp_verified })
                      }
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        c.whatsapp_verified ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {c.whatsapp_verified ? "Verified" : "Unverified"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={c.account_status}
                      disabled={savingId === c.id}
                      onChange={(e) =>
                        void patchCustomer(c.id, {
                          account_status: e.target.value as CustomerRow["account_status"],
                        })
                      }
                      className="rounded-lg border px-2 py-1 text-xs font-medium"
                    >
                      <option value="pending">pending</option>
                      <option value="active">active</option>
                      <option value="suspended">suspended</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(c)}
                        className="rounded-lg border px-2.5 py-1 text-xs font-medium"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(c.id);
                          setTab("orders");
                        }}
                        className="rounded-lg border px-2.5 py-1 text-xs font-medium"
                      >
                        Orders
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === "orders" ? (
        <div className="rounded-2xl border bg-white p-4 shadow-sm dark:bg-neutral-900">
          <div className="divide-y text-sm">
            {filteredOrders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-medium">{o.order_code || o.id.slice(0, 8)}</span>
                  <span className="ml-2 text-xs text-neutral-500">
                    Customer: {o.customer_id?.slice(0, 8) || "Guest"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {typeof o.total_amount === "number" ? (
                    <span className="font-medium">৳{o.total_amount}</span>
                  ) : null}
                  <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs">{o.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm dark:bg-neutral-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-neutral-50 uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">IP</th>
                <th className="px-4 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5">{l.email}</td>
                  <td className="px-4 py-2.5 font-medium">{l.status}</td>
                  <td className="px-4 py-2.5">{l.ip_address || "-"}</td>
                  <td className="px-4 py-2.5">{new Date(l.created_at).toLocaleString("bn-BD")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl dark:bg-neutral-900">
            <h3 className="text-base font-semibold">Edit Customer Profile</h3>
            <div className="mt-4 space-y-3 text-sm">
              <label className="block text-xs">
                Full Name
                <input
                  value={editing.full_name}
                  onChange={(e) => setEditing({ ...editing, full_name: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs">
                Phone
                <input
                  value={editing.phone}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs">
                WhatsApp Number
                <input
                  value={editing.whatsapp_number || ""}
                  onChange={(e) => setEditing({ ...editing, whatsapp_number: e.target.value })}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void patchCustomer(editing.id, {
                    full_name: editing.full_name,
                    phone: editing.phone,
                    whatsapp_number: editing.whatsapp_number,
                  })
                }
                className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default AdminCustomersPanel;
