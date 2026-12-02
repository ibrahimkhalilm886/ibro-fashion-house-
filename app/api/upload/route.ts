import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const isVideo = file.type.startsWith("video/");
    const ext =
      file.name.split(".").pop()?.toLowerCase() || (isVideo ? "mp4" : "jpg");
    const folder = isVideo ? "videos" : "images";
    const fileName = `${folder}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;

    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { error } = await supabase.storage
        .from("store-media")
        .upload(fileName, arrayBuffer, {
          contentType: file.type || (isVideo ? "video/mp4" : "image/jpeg"),
          upsert: true,
        });

      if (!error) {
        const { data } = supabase.storage
          .from("store-media")
          .getPublicUrl(fileName);
        if (data?.publicUrl) {
          return NextResponse.json({ url: data.publicUrl, mediaType: isVideo ? "video" : "image" });
        }
      }
    }

    // Fallback when Supabase Storage is unavailable
    const mime = file.type || (isVideo ? "video/mp4" : "image/jpeg");
    const base64 = buffer.toString("base64");
    return NextResponse.json({
      url: `data:${mime};base64,${base64}`,
      mediaType: isVideo ? "video" : "image",
      fallback: true,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
