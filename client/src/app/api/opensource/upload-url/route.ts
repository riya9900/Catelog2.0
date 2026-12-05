import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth-server";
import { presignR2Put } from "@/lib/r2";

const MB = 1024 * 1024;
const TYPES: Record<string, { kind: "image" | "video"; ext: string; maxBytes: number }> = {
  "image/png": { kind: "image", ext: "png", maxBytes: 5 * MB },
  "image/jpeg": { kind: "image", ext: "jpg", maxBytes: 5 * MB },
  "image/webp": { kind: "image", ext: "webp", maxBytes: 5 * MB },
  "video/mp4": { kind: "video", ext: "mp4", maxBytes: 50 * MB },
  "video/webm": { kind: "video", ext: "webm", maxBytes: 50 * MB },
};

export interface UploadUrlResponse {
  uploadUrl: string;
  publicUrl: string;
}

/** Hands the browser a signed R2 upload URL for one screenshot or demo video. */
export async function POST(req: Request) {
  if (!(await isAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { contentType?: string; size?: number } | null;
  const spec = body?.contentType ? TYPES[body.contentType] : undefined;
  if (!spec || !body?.contentType) {
    return NextResponse.json({ error: "Use PNG, JPG, WebP, MP4 or WebM." }, { status: 415 });
  }
  if (typeof body.size !== "number" || body.size <= 0 || body.size > spec.maxBytes) {
    return NextResponse.json({ error: `That file is over the ${spec.maxBytes / MB} MB limit.` }, { status: 413 });
  }

  try {
    const out = await presignR2Put(`agent-assets/${spec.kind}s/${crypto.randomUUID()}.${spec.ext}`, body.contentType);
    return NextResponse.json(out satisfies UploadUrlResponse);
  } catch (e) {
    console.error("[opensource/upload-url] failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Storage isn't available right now." }, { status: 502 });
  }
}
