import { NextResponse } from "next/server";
import { unzipSync } from "fflate";
import { isAuthenticated } from "@/lib/auth-server";
import { uploadToR2 } from "@/lib/r2";
import {
  looksLikeScript,
  MAX_PACKAGE_BYTES,
  MAX_PACKAGE_FILES,
  MAX_SKILL_MD_BYTES,
  parseSkillMd,
  type PackageStats,
  type SkillFrontmatter,
} from "@/lib/skill-package";
import { SKILL_ZIP_MAX_BYTES, type SkillCheck } from "@/lib/skill-meta";

export interface SkillCandidate {
  /** Path of SKILL.md inside the source, e.g. "skills/pdf-editor/SKILL.md". */
  path: string;
  folder: string;
  frontmatter: SkillFrontmatter;
  /** Full SKILL.md text (capped). */
  content: string;
  fileCount: number;
  totalBytes: number;
  checks: SkillCheck[];
  /** No failing checks. */
  valid: boolean;
}

export type SkillSource =
  | {
      type: "github";
      url: string;
      repoFullName: string;
      branch: string;
      commitSha?: string;
      repoLicense: string | null;
      repoDescription: string | null;
      owner: { login: string; avatar: string };
      archived: boolean;
    }
  | { type: "zip"; fileName: string; size: number; packageUrl: string | null };

export type InspectResponse =
  | { ok: true; source: SkillSource; candidates: SkillCandidate[]; truncated: boolean }
  | { ok: false; error: string };

const GH = "https://api.github.com";
const MAX_CANDIDATES = 30;
const SKIP_DIRS = /(^|\/)(node_modules|\.git|dist|build|vendor)\//;

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error } satisfies InspectResponse, { status });

function gh(path: string) {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "catelog-skill-inspect",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return fetch(`${GH}${path}`, { headers, signal: AbortSignal.timeout(12_000), cache: "no-store" });
}

interface GhTarget {
  owner: string;
  repo: string;
  /** Everything after /tree/ or /blob/ (branch and path are ambiguous when a branch has slashes). */
  rest: string[];
}

function parseGithubUrl(input: string): GhTarget | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !["github.com", "www.github.com"].includes(u.hostname)) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  const [owner, repoRaw, kind, ...rest] = parts;
  const repo = repoRaw?.replace(/\.git$/, "");
  if (!owner || !repo || !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
  if (kind && kind !== "tree" && kind !== "blob") return null;
  return { owner, repo, rest: kind ? rest : [] };
}

interface TreeEntry {
  path: string;
  type: string;
  size?: number;
}

async function fetchTree(fullName: string, ref: string): Promise<{ sha: string; tree: TreeEntry[]; truncated: boolean } | null> {
  const res = await gh(`/repos/${fullName}/git/trees/${encodeURIComponent(ref)}?recursive=1`).catch(() => null);
  if (!res?.ok) return null;
  const j = await res.json();
  return { sha: String(j.sha ?? ""), tree: (j.tree ?? []) as TreeEntry[], truncated: !!j.truncated };
}

async function rawText(fullName: string, ref: string, path: string): Promise<string | null> {
  const url = `https://raw.githubusercontent.com/${fullName}/${encodeURIComponent(ref)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!res.ok) return null;
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_SKILL_MD_BYTES) return "";
    const text = await res.text();
    return text.length > MAX_SKILL_MD_BYTES ? "" : text;
  } catch {
    return null;
  }
}

/** Build candidates from a flat list of files (shared by the GitHub and ZIP paths). */
function candidatesFrom(
  files: { path: string; size: number }[],
  read: (path: string) => Promise<string | null> | string | null,
  scope: string,
) {
  const skillFiles = files
    .filter((f) => f.path.split("/").pop() === "SKILL.md" && !SKIP_DIRS.test(f.path))
    .filter((f) => !scope || f.path === scope || f.path.startsWith(`${scope}/`))
    .sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path));
  const truncated = skillFiles.length > MAX_CANDIDATES;

  const build = async (f: { path: string; size: number }): Promise<SkillCandidate> => {
    const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    const inFolder = files.filter((x) => (dir ? x.path.startsWith(`${dir}/`) : true));
    // A SKILL.md at the root of a repo owns the whole repo; one in a subfolder owns only that folder.
    // Nested skills inside this folder aren't part of it.
    const nested = skillFiles.filter((s) => s.path !== f.path && dir !== "" && s.path.startsWith(`${dir}/`)).map((s) => s.path.slice(0, s.path.lastIndexOf("/") + 1));
    const own = inFolder.filter((x) => !nested.some((n) => x.path.startsWith(n)));
    const stats: PackageStats = {
      fileCount: own.length,
      totalBytes: own.reduce((n, x) => n + x.size, 0),
      folderName: dir ? dir.split("/").pop()! : "",
      hasScripts: own.some((x) => looksLikeScript(x.path)),
    };
    const text = await read(f.path);
    if (text === null || text === "") {
      return {
        path: f.path,
        folder: dir,
        frontmatter: { name: null, description: null, license: null, compatibility: null, allowedTools: null, version: null },
        content: "",
        fileCount: stats.fileCount,
        totalBytes: stats.totalBytes,
        checks: [
          {
            id: "read",
            label: "SKILL.md",
            level: "fail",
            message: text === "" ? "SKILL.md is larger than 256 KB." : "Couldn't read SKILL.md.",
          },
        ],
        valid: false,
      };
    }
    const parsed = parseSkillMd(text, stats);
    return {
      path: f.path,
      folder: dir,
      frontmatter: parsed.frontmatter,
      content: text,
      fileCount: stats.fileCount,
      totalBytes: stats.totalBytes,
      checks: parsed.checks,
      valid: !parsed.checks.some((c) => c.level === "fail"),
    };
  };

  return { skillFiles: skillFiles.slice(0, MAX_CANDIDATES), truncated, build };
}

async function inspectGithub(url: string): Promise<NextResponse> {
  const target = parseGithubUrl(url);
  if (!target) return fail("Paste a public GitHub repository or folder URL, like https://github.com/owner/repo.");

  const repoRes = await gh(`/repos/${target.owner}/${target.repo}`).catch(() => null);
  if (!repoRes) return fail("Couldn't reach GitHub. Please try again.", 502);
  if (repoRes.status === 404) return fail("We couldn't find that repository. It must exist and be public.", 404);
  if (repoRes.status === 403 || repoRes.status === 429) return fail("GitHub is limiting our requests right now. Try again shortly.", 429);
  if (!repoRes.ok) return fail("Couldn't read that repository from GitHub.", 502);
  const r = await repoRes.json();
  if (r.private) return fail("Only public repositories can be published.");

  const fullName: string = r.full_name;
  let branch: string = r.default_branch;
  let scope = "";
  let treeData = null as Awaited<ReturnType<typeof fetchTree>>;

  if (target.rest.length) {
    // The branch is the first segment(s) of `rest`; the remainder is the folder or file.
    for (let n = 1; n <= Math.min(4, target.rest.length); n++) {
      const ref = target.rest.slice(0, n).join("/");
      const t = await fetchTree(fullName, ref);
      if (t) {
        treeData = t;
        branch = ref;
        scope = target.rest.slice(n).join("/");
        break;
      }
    }
    if (!treeData) return fail("We couldn't find that branch or folder in the repository.", 404);
  } else {
    treeData = await fetchTree(fullName, branch);
    if (!treeData) return fail("Couldn't list the files in that repository.", 502);
  }
  if (scope.endsWith("/SKILL.md")) scope = scope.slice(0, -"/SKILL.md".length);
  else if (scope === "SKILL.md") scope = "";
  scope = scope.replace(/\/+$/, "");

  const files = treeData.tree.filter((e) => e.type === "blob").map((e) => ({ path: e.path, size: e.size ?? 0 }));
  const { skillFiles, truncated, build } = candidatesFrom(files, (p) => rawText(fullName, branch, p), scope);
  if (!skillFiles.length) {
    return fail(
      scope
        ? `No SKILL.md found in "${scope}". Point to the folder that contains SKILL.md.`
        : "No SKILL.md found in this repository. A skill is a folder with a SKILL.md file.",
      404,
    );
  }

  // Fetch in small batches so a big repo doesn't open 30 sockets at once.
  const candidates: SkillCandidate[] = [];
  for (let i = 0; i < skillFiles.length; i += 6) {
    candidates.push(...(await Promise.all(skillFiles.slice(i, i + 6).map(build))));
  }

  const source: SkillSource = {
    type: "github",
    url: r.html_url,
    repoFullName: fullName,
    branch,
    commitSha: treeData.sha ? treeData.sha.slice(0, 7) : undefined,
    repoLicense: r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : null,
    repoDescription: r.description ?? null,
    owner: { login: r.owner.login, avatar: r.owner.avatar_url },
    archived: !!r.archived,
  };
  return NextResponse.json({ ok: true, source, candidates, truncated: truncated || treeData.truncated } satisfies InspectResponse);
}

async function inspectZip(file: File): Promise<NextResponse> {
  if (!/\.zip$/i.test(file.name)) return fail("Upload a .zip file.");
  if (file.size > SKILL_ZIP_MAX_BYTES) return fail(`That ZIP is over the ${SKILL_ZIP_MAX_BYTES / 1024 / 1024} MB limit.`, 413);
  const buf = new Uint8Array(await file.arrayBuffer());
  // Magic number check; the extension alone proves nothing.
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) return fail("That file isn't a valid ZIP archive.");

  const sizes = new Map<string, number>();
  let entries = 0;
  let total = 0;
  let bomb = false;
  let extracted: Record<string, Uint8Array>;
  try {
    extracted = unzipSync(buf, {
      // Called for every entry before anything is decompressed: measure everything, only inflate SKILL.md.
      filter: (f) => {
        if (f.name.endsWith("/")) return false;
        entries++;
        total += f.originalSize;
        if (entries > 5000 || total > 200 * 1024 * 1024) bomb = true;
        if (f.name.includes("..") || f.name.startsWith("/")) return false;
        sizes.set(f.name, f.originalSize);
        return f.name.split("/").pop() === "SKILL.md" && f.originalSize <= MAX_SKILL_MD_BYTES && !bomb;
      },
    });
  } catch {
    return fail("Couldn't open that ZIP. It may be corrupted or password protected.");
  }
  if (bomb) return fail("That ZIP is too large once unpacked.");

  // Folders zipped on macOS/Windows usually sit inside one top-level directory; macOS also adds __MACOSX.
  let files = [...sizes.entries()].filter(([p]) => !p.startsWith("__MACOSX/") && !p.endsWith(".DS_Store")).map(([path, size]) => ({ path, size }));
  const tops = new Set(files.map((f) => f.path.split("/")[0]));
  const onlyTop = tops.size === 1 && files.every((f) => f.path.includes("/")) ? [...tops][0] : null;
  const strip = (p: string) => (onlyTop ? p.slice(onlyTop.length + 1) : p);
  const original = new Map(files.map((f) => [strip(f.path), f.path]));
  files = files.map((f) => ({ path: strip(f.path), size: f.size }));

  if (files.length > 5000) return fail("That ZIP has too many files.");
  const { skillFiles, truncated, build } = candidatesFrom(
    files,
    (p) => {
      const data = extracted[original.get(p) ?? p];
      return data ? new TextDecoder("utf-8").decode(data) : null;
    },
    "",
  );
  if (!skillFiles.length) return fail("No SKILL.md found in that ZIP. A skill is a folder with a SKILL.md file.", 404);
  if (skillFiles.some((f) => f.path === "SKILL.md") && files.length > MAX_PACKAGE_FILES * 4) return fail("That ZIP has too many files.");

  const candidates = await Promise.all(skillFiles.map(build));

  // Keep the archive so the listing can be installed later. Not fatal when storage is down.
  let packageUrl: string | null = null;
  try {
    packageUrl = await uploadToR2(`skill-packages/${crypto.randomUUID()}.zip`, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, "application/zip");
  } catch (e) {
    console.error("[skills/inspect] zip upload failed:", e instanceof Error ? e.message : e);
  }

  return NextResponse.json({
    ok: true,
    source: { type: "zip", fileName: file.name.slice(0, 120), size: file.size, packageUrl },
    candidates,
    truncated,
  } satisfies InspectResponse);
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) return fail("Sign in to publish a skill.", 401);
  try {
    const type = req.headers.get("content-type") ?? "";
    if (type.includes("multipart/form-data")) {
      const file = (await req.formData()).get("file");
      if (!(file instanceof File)) return fail("Choose a ZIP file to upload.");
      return await inspectZip(file);
    }
    const body = (await req.json().catch(() => null)) as { url?: string } | null;
    if (!body?.url) return fail("Paste a GitHub URL or upload a ZIP.");
    return await inspectGithub(body.url);
  } catch (e) {
    console.error("[skills/inspect] failed:", e instanceof Error ? e.message : e);
    return fail("Couldn't inspect that source. Please try again.", 502);
  }
}
