import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase";

async function uploadToGoogleDrive(
  refreshToken: string,
  fileName: string,
  content: string,
  folderId?: string
) {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Google token refresh failed (${tokenRes.status})`);
  }

  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    throw new Error("Google access_token missing");
  }

  const boundary = "ibro_backup_boundary";
  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType: "application/json",
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => "");
    throw new Error(`Drive upload failed (${uploadRes.status}): ${errText}`);
  }

  return uploadRes.json() as Promise<{ id?: string }>;
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!env.cronSecret || authHeader !== `Bearer ${env.cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron trigger" }, { status: 401 });
  }
  return runBackup("daily_full_backup", {});
}

export async function POST(req: NextRequest) {
  const adminKey = req.headers.get("x-admin-passkey");
  const expectedKey = process.env.ADMIN_PASSCODE || process.env.NEXT_PUBLIC_ADMIN_PASSCODE;
  if (expectedKey && adminKey !== expectedKey) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  return runBackup("manual_full_backup", body as Record<string, unknown>);
}

async function runBackup(backupType: string, fallbackData: Record<string, unknown>) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Supabase admin client not configured" },
      { status: 500 }
    );
  }

  const nowIso = new Date().toISOString();
  const timestamp = nowIso.replace(/[:.]/g, "-");
  const fileName = `IBRO_Fashion_House_Full_Backup_${timestamp}.json`;

  const [productsRes, ordersRes, settingsRes] = await Promise.all([
    supabase.from("products").select("*"),
    supabase.from("orders").select("*"),
    supabase.from("store_settings").select("*").eq("id", 1).single(),
  ]);

  const backupPayload = {
    exported_at: nowIso,
    store: "IBRO Fashion House",
    products: productsRes.data ?? fallbackData.products ?? [],
    orders: ordersRes.data ?? fallbackData.orders ?? [],
    settings: settingsRes.data ?? fallbackData.settings ?? {},
  };

  let uploadedToDrive = false;
  let driveFileId: string | null = null;
  let driveError: string | null = null;

  const refreshToken =
    settingsRes.data?.google_drive_refresh_token || process.env.GOOGLE_DRIVE_REFRESH_TOKEN;
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;

  if (refreshToken && env.googleClientId && env.googleClientSecret) {
    try {
      const driveFile = await uploadToGoogleDrive(
        refreshToken,
        fileName,
        JSON.stringify(backupPayload, null, 2),
        folderId
      );
      if (driveFile?.id) {
        uploadedToDrive = true;
        driveFileId = driveFile.id;
      }
    } catch (err) {
      driveError = err instanceof Error ? err.message : "Unknown Drive upload error";
    }
  } else {
    driveError = "Missing Google Drive refresh token or OAuth credentials";
  }

  const status = uploadedToDrive ? "success" : "failed_drive_upload";

  await supabase.from("backup_logs").insert({
    backup_type: backupType,
    status,
    error_message: driveError,
    drive_file_id: driveFileId,
    drive_file_name: fileName,
    records_count: {
      products: Array.isArray(backupPayload.products) ? backupPayload.products.length : 0,
      orders: Array.isArray(backupPayload.orders) ? backupPayload.orders.length : 0,
    },
  });

  if (uploadedToDrive) {
    await supabase
      .from("store_settings")
      .update({ last_backup_at: nowIso })
      .eq("id", 1);
  }

  return NextResponse.json({
    success: uploadedToDrive,
    status,
    fileName,
    uploadedToDrive,
    driveFileId,
    driveError,
  });
}
