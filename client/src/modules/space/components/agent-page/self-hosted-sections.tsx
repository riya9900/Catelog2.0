"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, GitCommit, GitFork, Star, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReadmeView } from "../open-source/readme-view";
import type { RepoInfo } from "@/app/api/opensource/repo/route";

export type OpenSourceInfo = {
  repoUrl: string;
  repoFullName: string;
  license?: string;
  runtime: string[];
  frameworks: string[];
  installCommand?: string;
  setupGuide?: string;
  env: string[];
};

const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);

function ago(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

/** Live GitHub facts + README for a self-hosted agent. Fetched client-side so the cached page stays fresh. */
const inflight = new Map<string, Promise<RepoInfo>>();
function loadRepo(repo: string) {
  let p = inflight.get(repo);
  if (!p) {
    p = fetch(`/api/opensource/repo?repo=${encodeURIComponent(repo)}`).then((r) =>
      r.ok ? (r.json() as Promise<RepoInfo>) : Promise.reject(new Error("repo")),
    );
    inflight.set(repo, p);
    p.catch(() => inflight.delete(repo));
    setTimeout(() => inflight.delete(repo), 60_000);
  }
  return p;
}

function useRepoInfo(repo: string) {
  const [info, setInfo] = useState<RepoInfo | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!repo) return;
    let off = false;
    loadRepo(repo)
      .then((d) => !off && setInfo(d))
      .catch(() => !off && setFailed(true));
    return () => {
      off = true;
    };
  }, [repo]);
  return { info, failed };
}

/** Stars, forks and last commit: the three numbers shown in the header. */
export function RepoStats({ repo }: { repo: string }) {
  const { info, failed } = useRepoInfo(repo);
  const loading = !failed;
  const items = [
    { icon: Star, label: "Stars", value: info ? compact(info.stars) : null },
    { icon: GitFork, label: "Forks", value: info ? compact(info.forks) : null },
    { icon: GitCommit, label: "Last commit", value: info?.lastCommit?.date ? ago(info.lastCommit.date) : null },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-foreground">
      {items.map(({ icon: Icon, label, value }) => (
        <span key={label} className="inline-flex items-center gap-1.5" title={label}>
          <Icon className="size-4 text-muted-foreground" />
          {value ?? <span className="text-muted-foreground">{loading ? "…" : "—"}</span>}
          <span className="text-xs text-muted-foreground">{label.toLowerCase()}</span>
        </span>
      ))}
    </div>
  );
}

export function VisitButton({ url }: { url: string }) {
  return (
    <Button render={<a href={url} target="_blank" rel="noopener noreferrer" />} nativeButton={false}>
      Visit on GitHub
      <ExternalLink className="size-4" />
    </Button>
  );
}

export function ReadmeSection({ repo }: { repo: string }) {
  const { info, failed } = useRepoInfo(repo);
  if (failed || (info && !info.readme)) {
    return <p className="text-sm text-muted-foreground">No README available. Open the repository on GitHub for details.</p>;
  }
  if (!info) return <div className="h-40 animate-pulse rounded-lg bg-muted" />;
  return (
    <div className="relative rounded-lg border border-border">
      <div className="max-h-96 overflow-y-auto p-5 scrollbar-thin">
        <ReadmeView markdown={info.readme!} repo={repo} branch={info.defaultBranch} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 rounded-b-lg bg-gradient-to-t from-background to-transparent" />
    </div>
  );
}

function CopyBlock({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2">
      <Terminal className="size-4 shrink-0 text-muted-foreground" />
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs">{text}</code>
      <button
        type="button"
        aria-label="Copy command"
        className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
        onClick={() => {
          void navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
      >
        {done ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}

/** Setup details the developer gave when registering. */
export function InstructionsSection({ os }: { os: OpenSourceInfo }) {
  const meta = [
    os.license && ["License", os.license],
    os.runtime.length > 0 && ["Runtime", os.runtime.join(", ")],
    os.frameworks.length > 0 && ["Frameworks", os.frameworks.join(", ")],
  ].filter(Boolean) as [string, string][];

  if (!os.installCommand && !os.setupGuide && os.env.length === 0 && meta.length === 0) {
    return <p className="text-sm text-muted-foreground">The developer hasn&apos;t added setup instructions yet.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {os.installCommand && <CopyBlock text={os.installCommand} />}
      {os.setupGuide && <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">{os.setupGuide}</p>}
      {os.env.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">Environment variables</span>
          <div className="flex flex-wrap gap-1.5">
            {os.env.map((e) => (
              <code key={e} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                {e}
              </code>
            ))}
          </div>
        </div>
      )}
      {meta.length > 0 && (
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
          {meta.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
