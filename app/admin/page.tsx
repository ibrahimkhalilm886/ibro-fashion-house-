{/* Header Logo, Footer Logo, About & Social Links Card */}
<div className="bg-white p-6 rounded-3xl border border-[#E6DFD3] shadow-xs space-y-4">
  <h3 className="text-base font-bold">🎨 Brand Logos, About Us &amp; Social Links</h3>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <div>
      <label className="block text-xs font-semibold mb-1">Header Logo URL</label>
      <input
        value={settings.logoUrl || ""}
        onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })}
        placeholder="https://..."
        className="w-full px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
      />
      <input
        type="file"
        accept="image/*"
        onChange={(e) => handleMediaFileUpload(e.target.files, "logo")}
        className="mt-1.5 text-[11px]"
      />
    </div>
    <div>
      <label className="block text-xs font-semibold mb-1">Footer Logo URL</label>
      <input
        value={(settings as StoreSettings & { footerLogoUrl?: string }).footerLogoUrl || ""}
        onChange={(e) =>
          setSettings({
            ...(settings as StoreSettings & { footerLogoUrl?: string }),
            footerLogoUrl: e.target.value,
          } as StoreSettings)
        }
        placeholder="https://..."
        className="w-full px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
      />
    </div>
  </div>

  <div>
    <label className="block text-xs font-semibold mb-1">Footer About Us Text</label>
    <textarea
      rows={2}
      value={(settings as StoreSettings & { aboutText?: string }).aboutText || ""}
      onChange={(e) =>
        setSettings({
          ...(settings as StoreSettings & { aboutText?: string }),
          aboutText: e.target.value,
        } as StoreSettings)
      }
      className="w-full px-3.5 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
    />
  </div>

  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
    {(["facebook", "instagram", "tiktok", "youtube"] as const).map((net) => {
      const links =
        (settings as StoreSettings & { socialLinks?: Record<string, string> }).socialLinks || {};
      return (
        <div key={net}>
          <label className="block text-xs font-semibold mb-1 capitalize">{net} URL</label>
          <input
            value={links[net] || ""}
            onChange={(e) =>
              setSettings({
                ...(settings as StoreSettings & { socialLinks?: Record<string, string> }),
                socialLinks: { ...links, [net]: e.target.value },
              } as StoreSettings)
            }
            placeholder={`https://${net}.com/...`}
            className="w-full px-3 py-2 rounded-xl border bg-[#FAF7F2] text-xs"
          />
        </div>
      );
    })}
  </div>
</div>
