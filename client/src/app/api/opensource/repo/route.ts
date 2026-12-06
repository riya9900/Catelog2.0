import { NextResponse } from "next/server";

/** Public, read-only GitHub facts for a self-hosted agent's page: stars, forks, last commit and the README. */
export interface RepoInfo {
  stars: number;
  forks: number;
  defaultBranch: string;
  lastCommit: { date: string; message: string } | null;
  readme: string | null;
}

const GH = "https://api.github.com";
const CACHE_MS = 10 * 60_000;
const MAX_README_CHARS = 80_000;
const cache = new Map<string, { at: number; info: RepoInfo }>();

function gh(path: string) {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "catelog-agent-page",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return fetch(`${GH}${path}`, { headers, signal: AbortSignal.timeout(10_000), cache: "no-store" });
}

export async function GET(req: Request) {
  const repo = new URL(req.url).searchParams.get("repo") ?? "";
  if (!/^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(repo)) {
    return NextResponse.json({ error: "Invalid repository." }, { status: 400 });
  }
  const key = repo.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json(hit.info);

  try {
    const res = await gh(`/repos/${repo}`);
    if (!res.ok) return NextResponse.json({ error: "Repository unavailable." }, { status: res.status === 404 ? 404 : 502 });
    const r = await res.json();
    const branch: string = r.default_branch ?? "main";

    const [commitRes, readmeRes] = await Promise.all([
      gh(`/repos/${repo}/commits?per_page=1&sha=${encodeURIComponent(branch)}`).catch(() => null),
      fetch(`https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/README.md`, {
        signal: AbortSignal.timeout(8_000),
        cache: "no-store",
      }).catch(() => null),
    ]);

    let lastCommit: RepoInfo["lastCommit"] = null;
    if (commitRes?.ok) {
      const c = (await commitRes.json())?.[0];
      if (c) lastCommit = { date: c.commit?.committer?.date ?? c.commit?.author?.date, message: String(c.commit?.message ?? "").split("\n")[0].slice(0, 120) };
    }
    const readme = readmeRes?.ok ? (await readmeRes.text()).slice(0, MAX_README_CHARS) : null;

    const info: RepoInfo = { stars: r.stargazers_count ?? 0, forks: r.forks_count ?? 0, defaultBranch: branch, lastCommit, readme };
    cache.set(key, { at: Date.now(), info });
    return NextResponse.json(info);
  } catch {
    return NextResponse.json({ error: "Could not reach GitHub." }, { status: 502 });
  }
}
