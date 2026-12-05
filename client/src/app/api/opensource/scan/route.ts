import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { parse as parseToml, TomlError } from "smol-toml";
import { isAuthenticated } from "@/lib/auth-server";
import { isAcceptedLicense, validateManifest, type CatelogManifest, type ManifestIssue } from "@/lib/catelog-manifest";

export type Activity = "active" | "maintained" | "slow" | "inactive";

export interface ScanResult {
  repo: {
    id: number;
    fullName: string;
    url: string;
    description: string | null;
    homepage: string | null;
    owner: { login: string; type: "User" | "Organization"; avatar: string };
    license: { spdx: string | null; name: string } | null;
    licenseOk: boolean;
    stars: number;
    forks: number;
    openIssues: number;
    topics: string[];
    language: string | null;
    archived: boolean;
    forkOf: string | null;
    defaultBranch: string;
    pushedAt: string;
  };
  latestCommit: { sha: string; date: string; message: string } | null;
  latestRelease: { tag: string; date: string } | null;
  readme: { found: boolean; content: string; truncated: boolean };
  activity: Activity;
  manifest:
    | { status: "not_found" }
    | { status: "invalid"; issues: ManifestIssue[] }
    | { status: "valid"; data: CatelogManifest };
}

export type ScanResponse = { ok: true; scan: ScanResult } | { ok: false; error: string };

const GH = "https://api.github.com";
const MAX_MANIFEST_BYTES = 64 * 1024;

function parseRepoUrl(input: string): { owner: string; repo: string } | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !["github.com", "www.github.com"].includes(u.hostname)) return null;
  const [owner, repoRaw] = u.pathname.split("/").filter(Boolean);
  const repo = repoRaw?.replace(/\.git$/, "");
  if (!owner || !repo || !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
  return { owner, repo };
}

/** Raw file contents come from raw.githubusercontent.com, which doesn't count against the API rate limit. */
async function rawFile(fullName: string, branch: string, names: string[]): Promise<string | null> {
  for (const name of names) {
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${fullName}/${encodeURIComponent(branch)}/${name}`, {
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      });
      if (res.ok) return await res.text();
    } catch {
      // try the next name
    }
  }
  return null;
}

// Repeat scans of the same repo are served from memory for a few minutes.
const CACHE_MS = 5 * 60_000;
const cache = new Map<string, { at: number; scan: ScanResult }>();

function gh(path: string) {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "catelog-scan",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return fetch(`${GH}${path}`, { headers, signal: AbortSignal.timeout(10_000), cache: "no-store" });
}

function activityOf(pushedAt: string, archived: boolean): Activity {
  if (archived) return "inactive";
  const days = (Date.now() - new Date(pushedAt).getTime()) / 86_400_000;
  return days <= 90 ? "active" : days <= 365 ? "maintained" : days <= 730 ? "slow" : "inactive";
}

const MAX_README_CHARS = 120_000;

export async function GET(req: Request) {
  const hasSession = (await cookies()).getAll().some((c) => c.name.includes("session_token"));
  if (!hasSession || !(await isAuthenticated())) {
    return NextResponse.json({ ok: false, error: "Sign in to register an agent." } satisfies ScanResponse, { status: 401 });
  }

  const target = parseRepoUrl(new URL(req.url).searchParams.get("url") ?? "");
  if (!target) {
    return NextResponse.json(
      { ok: false, error: "Paste a public GitHub repository URL, like https://github.com/owner/repo." } satisfies ScanResponse,
      { status: 400 },
    );
  }

  const key = `${target.owner}/${target.repo}`.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json({ ok: true, scan: hit.scan } satisfies ScanResponse);

  try {
    const res = await gh(`/repos/${target.owner}/${target.repo}`);
    if (res.status === 404) {
      return NextResponse.json(
        { ok: false, error: "We couldn't find that repository. It must exist and be public." } satisfies ScanResponse,
        { status: 404 },
      );
    }
    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
      const mins = reset ? Math.max(1, Math.ceil((reset - Date.now()) / 60_000)) : null;
      return NextResponse.json(
        {
          ok: false,
          error: `GitHub is limiting our requests right now. Try again${mins ? ` in about ${mins} min` : " shortly"}.`,
        } satisfies ScanResponse,
        { status: 429 },
      );
    }
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const r = await res.json();
    if (r.private) {
      return NextResponse.json({ ok: false, error: "Only public repositories can be registered." } satisfies ScanResponse, {
        status: 400,
      });
    }

    const base = `/repos/${r.full_name}`;
    const branch: string = r.default_branch;

    const [commitRes, releaseRes, readmeText, manifestText] = await Promise.all([
      gh(`${base}/commits/${encodeURIComponent(branch)}`).catch(() => null),
      gh(`${base}/releases/latest`).catch(() => null),
      rawFile(r.full_name, branch, ["README.md", "readme.md", "README.rst", "README"]),
      rawFile(r.full_name, branch, ["catelog.toml"]),
    ]);

    const commit = commitRes?.ok ? await commitRes.json() : null;
    const release = releaseRes?.ok ? await releaseRes.json() : null;
    const readme = readmeText ?? "";

    let manifest: ScanResult["manifest"] = { status: "not_found" };
    if (manifestText !== null) {
      const text = manifestText;
      if (text.length > MAX_MANIFEST_BYTES) {
        manifest = { status: "invalid", issues: [{ path: "", message: "catelog.toml is larger than 64 KB." }] };
      } else {
        try {
          const { manifest: data, issues } = validateManifest(parseToml(text));
          manifest = data && !issues.length ? { status: "valid", data } : { status: "invalid", issues };
        } catch (e) {
          manifest = {
            status: "invalid",
            issues: [
              {
                path: e instanceof TomlError ? `line ${e.line}` : "",
                message: e instanceof TomlError ? e.message.split("\n")[0] : "Not valid TOML.",
              },
            ],
          };
        }
      }
    }

    const spdx: string | null = r.license?.spdx_id ?? null;
    const scan: ScanResult = {
      repo: {
        id: r.id,
        fullName: r.full_name,
        url: r.html_url,
        description: r.description ?? null,
        homepage: r.homepage || null,
        owner: { login: r.owner.login, type: r.owner.type, avatar: r.owner.avatar_url },
        license: r.license ? { spdx, name: r.license.name } : null,
        licenseOk: isAcceptedLicense(spdx),
        stars: r.stargazers_count,
        forks: r.forks_count,
        openIssues: r.open_issues_count,
        topics: r.topics ?? [],
        language: r.language ?? null,
        archived: !!r.archived,
        forkOf: r.fork ? (r.parent?.full_name ?? "another repository") : null,
        defaultBranch: branch,
        pushedAt: r.pushed_at,
      },
      latestCommit: commit
        ? {
            sha: String(commit.sha).slice(0, 7),
            date: commit.commit?.committer?.date ?? r.pushed_at,
            message: String(commit.commit?.message ?? "").split("\n")[0].slice(0, 100),
          }
        : null,
      latestRelease: release ? { tag: release.tag_name, date: release.published_at ?? release.created_at } : null,
      readme: {
        found: readme.trim().length > 0,
        content: readme.slice(0, MAX_README_CHARS),
        truncated: readme.length > MAX_README_CHARS,
      },
      activity: activityOf(r.pushed_at, !!r.archived),
      manifest,
    };
    cache.set(key, { at: Date.now(), scan });
    return NextResponse.json({ ok: true, scan } satisfies ScanResponse);
  } catch (e) {
    console.error("[opensource/scan] failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "Couldn't reach GitHub. Please try again." } satisfies ScanResponse, {
      status: 502,
    });
  }
}
