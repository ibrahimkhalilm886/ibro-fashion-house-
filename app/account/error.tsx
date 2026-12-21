"use client";

export default function AccountError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FAF7F2] p-6 text-[#0F2537]">
      <div className="max-w-md w-full rounded-2xl border border-[#E6DFD3] bg-white p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-bold">Account পেজ লোড হতে সমস্যা হয়েছে</h2>
        <p className="text-xs text-[#5A6F78] break-words">
          {error.message || "Unexpected rendering error"}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-[#0F2537] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          আবার চেষ্টা করুন
        </button>
      </div>
    </main>
  );
}
