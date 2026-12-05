"use client";

import React, { useRef, useState } from "react";
import { CircleAlert, Film, RefreshCw, X } from "lucide-react";
import type { UploadUrlResponse } from "@/app/api/opensource/upload-url/route";

export const MAX_IMAGES = 5;
export const MAX_VIDEOS = 1;
export const IMAGE_MAX_MB = 5;
export const VIDEO_MAX_MB = 50;

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm"];
const MB = 1024 * 1024;

export interface AssetFile {
  id: string;
  file: File;
  /** Object URL for the preview; revoke it when the asset is removed. */
  url: string;
  kind: "image" | "video";
  status: "uploading" | "ready" | "error";
  /** 0 to 100 while uploading. */
  progress: number;
  /** The public Cloudflare R2 URL once uploaded. */
  publicUrl?: string;
  error?: string;
}

type SetAssets = React.Dispatch<React.SetStateAction<AssetsDraft>>;

export interface AssetsDraft {
  images: AssetFile[];
  video: AssetFile | null;
}

export const EMPTY_ASSETS: AssetsDraft = { images: [], video: null };

export function revokeAssets(a: AssetsDraft) {
  for (const f of [...a.images, ...(a.video ? [a.video] : [])]) URL.revokeObjectURL(f.url);
}

const fmtSize = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Three stacked cards in purple shades, with a plus on the front one. */
function Illustration() {
  return (
    <div className="relative mx-auto h-28 w-40" aria-hidden>
      <div className="absolute left-2 top-5 h-20 w-16 -rotate-6 rounded-xl bg-gradient-to-br from-violet-200 to-violet-300 shadow-md dark:from-violet-900 dark:to-violet-800">
        <div className="mx-auto mt-5 w-9 space-y-1.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-0.5 rounded-full bg-white/70" />
          ))}
        </div>
      </div>
      <div className="absolute right-2 top-5 h-20 w-16 rotate-6 rounded-xl bg-gradient-to-br from-fuchsia-200 to-violet-300 shadow-md dark:from-fuchsia-900 dark:to-violet-800">
        <div className="mx-auto mt-5 w-9 space-y-1.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-0.5 rounded-full bg-white/70" />
          ))}
        </div>
      </div>
      <div className="absolute left-1/2 top-0 flex h-24 w-[72px] -translate-x-1/2 items-center justify-center rounded-xl bg-gradient-to-br from-violet-400 to-violet-600 shadow-xl">
        <svg viewBox="0 0 32 32" className="size-9 text-white" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="16" cy="16" r="12" />
          <path d="M16 10v12M10 16h12" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

function Row({ asset, onRemove, onRetry }: { asset: AssetFile; onRemove: () => void; onRetry: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 shadow-2xs">
      <div className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
        {asset.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={asset.url} alt="" className="size-full object-cover" />
        ) : (
          <>
            <video src={asset.url} muted preload="metadata" className="size-full object-cover" />
            <Film className="absolute size-4 text-white drop-shadow" />
          </>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{asset.file.name}</p>
        {asset.status === "uploading" ? (
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
              <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${asset.progress}%` }} />
            </div>
            <span className="w-9 text-right text-[11px] font-medium tabular-nums text-foreground">{asset.progress}%</span>
          </div>
        ) : asset.status === "error" ? (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">{asset.error ?? "Upload failed."}</p>
        ) : (
          <p className="text-xs text-zinc-700 dark:text-zinc-300">
            {fmtSize(asset.file.size)} · <span className="font-medium text-violet-700 dark:text-violet-300">Uploaded</span>
          </p>
        )}
      </div>
      <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-foreground">
        {asset.kind === "image" ? "Screenshot" : "Demo video"}
      </span>
      {asset.status === "error" && (
        <button
          type="button"
          aria-label={`Retry ${asset.file.name}`}
          onClick={onRetry}
          className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted"
        >
          <RefreshCw className="size-4" />
        </button>
      )}
      <button
        type="button"
        aria-label={`Remove ${asset.file.name}`}
        onClick={onRemove}
        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-muted hover:text-foreground dark:text-zinc-300"
      >
        <X className="size-4" />
      </button>
    </li>
  );
}

export function AssetsStep({ assets, setAssets }: { assets: AssetsDraft; setAssets: SetAssets }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrs = useRef(new Map<string, XMLHttpRequest>());
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const patch = (id: string, change: Partial<AssetFile>) =>
    setAssets((prev) => ({
      images: prev.images.map((a) => (a.id === id ? { ...a, ...change } : a)),
      video: prev.video?.id === id ? { ...prev.video, ...change } : prev.video,
    }));

  // Straight to Cloudflare R2 with a short-lived signed URL, so big videos never pass through our server.
  const upload = async (asset: AssetFile) => {
    patch(asset.id, { status: "uploading", progress: 0, error: undefined });
    try {
      const res = await fetch("/api/opensource/upload-url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contentType: asset.file.type, size: asset.file.size }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<UploadUrlResponse> & { error?: string };
      if (!res.ok || !data.uploadUrl || !data.publicUrl) throw new Error(data.error ?? "Couldn't start the upload.");

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrs.current.set(asset.id, xhr);
        xhr.open("PUT", data.uploadUrl!);
        xhr.setRequestHeader("content-type", asset.file.type);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) patch(asset.id, { progress: Math.round((e.loaded / e.total) * 100) });
        };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Upload was rejected.")));
        xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
        xhr.onabort = () => reject(new Error("aborted"));
        xhr.send(asset.file);
      });
      patch(asset.id, { status: "ready", progress: 100, publicUrl: data.publicUrl });
    } catch (e) {
      if (e instanceof Error && e.message === "aborted") return;
      patch(asset.id, { status: "error", error: e instanceof Error ? e.message : "Upload failed." });
    } finally {
      xhrs.current.delete(asset.id);
    }
  };

  const addFiles = (list: FileList | File[]) => {
    const errs: string[] = [];
    const added: AssetFile[] = [];
    let imageCount = assets.images.length;
    let hasVideo = !!assets.video;
    const make = (file: File, kind: AssetFile["kind"]): AssetFile => ({
      id: crypto.randomUUID(),
      file,
      url: URL.createObjectURL(file),
      kind,
      status: "uploading",
      progress: 0,
    });

    for (const file of Array.from(list)) {
      if (IMAGE_TYPES.includes(file.type)) {
        if (file.size > IMAGE_MAX_MB * MB) errs.push(`${file.name} is over ${IMAGE_MAX_MB} MB.`);
        else if (imageCount >= MAX_IMAGES) errs.push(`Only ${MAX_IMAGES} screenshots are allowed. ${file.name} was skipped.`);
        else {
          imageCount++;
          added.push(make(file, "image"));
        }
      } else if (VIDEO_TYPES.includes(file.type)) {
        if (file.size > VIDEO_MAX_MB * MB) errs.push(`${file.name} is over ${VIDEO_MAX_MB} MB.`);
        else if (hasVideo) errs.push(`Only ${MAX_VIDEOS} video is allowed. ${file.name} was skipped.`);
        else {
          hasVideo = true;
          added.push(make(file, "video"));
        }
      } else {
        errs.push(`${file.name} isn't supported. Use PNG, JPG, WebP, MP4 or WebM.`);
      }
    }
    setErrors(errs);
    if (!added.length) return;
    setAssets((prev) => ({
      images: [...prev.images, ...added.filter((a) => a.kind === "image")],
      video: prev.video ?? added.find((a) => a.kind === "video") ?? null,
    }));
    added.forEach(upload);
  };

  const remove = (asset: AssetFile) => {
    xhrs.current.get(asset.id)?.abort();
    URL.revokeObjectURL(asset.url);
    setErrors([]);
    setAssets((prev) => ({
      images: prev.images.filter((a) => a.id !== asset.id),
      video: prev.video?.id === asset.id ? null : prev.video,
    }));
  };

  const all = [...assets.images, ...(assets.video ? [assets.video] : [])];

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border border-dashed px-6 py-8 text-center transition-colors ${
          dragging ? "border-violet-500 bg-violet-500/10" : "border-zinc-400 bg-card dark:border-zinc-600"
        }`}
      >
        <Illustration />
        <p className="mt-4 text-base font-medium text-foreground">Drag and drop files here</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-1 cursor-pointer text-sm font-medium text-violet-700 underline underline-offset-4 hover:text-violet-900 dark:text-violet-300 dark:hover:text-violet-100"
        >
          Or choose a file
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(",")}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 text-xs text-zinc-700 dark:text-zinc-300">
        <p>
          Screenshots: PNG, JPG, WebP · up to {MAX_IMAGES}, {IMAGE_MAX_MB} MB each
        </p>
        <p>
          Demo video: MP4, WebM · {MAX_VIDEOS} only, {VIDEO_MAX_MB} MB max
        </p>
      </div>

      <div className="flex items-center gap-2">
        {[
          ["Screenshots", assets.images.length, MAX_IMAGES],
          ["Video", assets.video ? 1 : 0, MAX_VIDEOS],
        ].map(([label, n, max]) => (
          <span
            key={label}
            className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2.5 py-0.5 text-xs font-medium tabular-nums text-foreground"
          >
            {label} {n}/{max}
          </span>
        ))}
      </div>

      {errors.length > 0 && (
        <ul className="space-y-1.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3">
          {errors.map((e) => (
            <li key={e} className="flex items-start gap-2 text-xs font-medium text-foreground">
              <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-red-600 dark:text-red-400" />
              {e}
            </li>
          ))}
        </ul>
      )}

      {all.length > 0 && (
        <ul className="space-y-2.5">
          {all.map((a) => (
            <Row key={a.id} asset={a} onRemove={() => remove(a)} onRetry={() => upload(a)} />
          ))}
        </ul>
      )}
    </div>
  );
}
