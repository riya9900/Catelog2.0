"use client";

import React from "react";
import { Check, FileCheck2 } from "lucide-react";
import {
  AGENT_CATEGORIES,
  ENV_NAME_RE,
  MAX_CATEGORIES,
  RUNTIMES,
  RUNTIME_LABELS,
  type Runtime,
} from "@/lib/catelog-manifest";
import type { ScanResult } from "@/app/api/opensource/scan/route";
import { TagInput } from "./tag-input";
import { ReadmeView } from "./readme-view";

export interface ProfileDraft {
  name: string;
  tagline: string;
  categories: string[];
  runtime: Runtime[];
  installCommand: string;
  docsUrl: string;
  prerequisites: string[];
  models: string[];
  frameworks: string[];
  env: string[];
  /** Which fields were filled in from catelog.toml, to show where they came from. */
  fromManifest: Partial<Record<"name" | "tagline" | "runtime" | "install" | "stack" | "env", boolean>>;
}

export function draftFromScan(scan: ScanResult): ProfileDraft {
  const m = scan.manifest.status === "valid" ? scan.manifest.data : null;
  return {
    name: m?.agent.name ?? scan.repo.fullName.split("/")[1] ?? "",
    tagline: m?.agent.tagline ?? scan.repo.description?.slice(0, 140) ?? "",
    categories: [],
    runtime: m?.agent.runtime ?? [],
    installCommand: m?.install.command ?? "",
    docsUrl: m?.install.docs ?? "",
    prerequisites: m?.install.prerequisites ?? [],
    models: m?.stack.models ?? [],
    frameworks: m?.stack.frameworks ?? [],
    env: m?.requirements.env ?? [],
    fromManifest: m
      ? {
          name: true,
          tagline: !!m.agent.tagline,
          runtime: true,
          install: !!(m.install.command || m.install.docs || m.install.prerequisites.length),
          stack: !!(m.stack.models.length || m.stack.frameworks.length),
          env: m.requirements.env.length > 0,
        }
      : {},
  };
}

/** The first thing stopping the dev from continuing, or null. */
export function profileProblem(d: ProfileDraft): string | null {
  if (!d.name.trim()) return "Give your agent a name.";
  if (d.tagline.trim().length < 10) return "Write a tagline of at least 10 characters.";
  if (d.categories.length < 1) return "Pick 1 to 3 categories.";
  if (d.runtime.length < 1) return "Choose at least one runtime type.";
  if (d.docsUrl.trim()) {
    try {
      if (new URL(d.docsUrl.trim()).protocol !== "https:") throw new Error();
    } catch {
      return "The docs link must be an https:// URL.";
    }
  }
  return null;
}

const inputCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-background px-3 text-sm text-foreground shadow-2xs outline-none transition-all placeholder:text-zinc-500 focus:border-foreground focus:ring-2 focus:ring-foreground/10 dark:border-zinc-700 dark:placeholder:text-zinc-400";

function Section({
  title,
  hint,
  fromManifest,
  right,
  children,
}: {
  title: string;
  hint: string;
  fromManifest?: boolean;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 border-b border-border pb-6 last:border-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {fromManifest && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-foreground">
                <FileCheck2 className="size-3" />
                From catelog.toml
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">{hint}</p>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

function Chip({
  selected,
  disabled,
  onClick,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
        selected
          ? "border-violet-500 bg-violet-500/20"
          : "border-border bg-card hover:border-violet-500/50 hover:bg-violet-500/10"
      }`}
    >
      {selected && <Check className="size-3 text-violet-600 dark:text-violet-400" strokeWidth={3} />}
      {children}
    </button>
  );
}

export function ProfileStep({
  draft,
  onChange,
  scan,
}: {
  draft: ProfileDraft;
  onChange: (d: ProfileDraft) => void;
  scan: ScanResult;
}) {
  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => onChange({ ...draft, [k]: v });
  const full = draft.categories.length >= MAX_CATEGORIES;
  const from = draft.fromManifest;

  return (
    <div className="space-y-6 pb-2">
      <Section
        title="Your README"
        hint="This is the description on your listing page. It's read straight from GitHub, so edit it there and scan again."
      >
        {scan.readme.found ? (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-2xs">
            <ReadmeView markdown={scan.readme.content} repo={scan.repo.fullName} branch={scan.repo.defaultBranch} />
            {scan.readme.truncated && (
              <p className="mt-3 text-xs font-medium text-foreground">This README is long, so only the start is shown here.</p>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-zinc-400 bg-card p-6 text-center text-sm font-medium text-foreground dark:border-zinc-600">
            No README
          </div>
        )}
      </Section>

      <Section title="Name and tagline" hint="How your agent appears in search results." fromManifest={from.name}>
        <div className="space-y-3">
          <div className="relative">
            <input
              value={draft.name}
              onChange={(e) => set("name", e.target.value.slice(0, 60))}
              placeholder="Job Hunter"
              aria-label="Agent name"
              className={inputCls}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
              {draft.name.length}/60
            </span>
          </div>
          <div className="relative">
            <input
              value={draft.tagline}
              onChange={(e) => set("tagline", e.target.value.slice(0, 140))}
              placeholder="One line on what it does"
              aria-label="Tagline"
              className={`${inputCls} pr-16`}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
              {draft.tagline.length}/140
            </span>
          </div>
        </div>
      </Section>

      <Section
        title="Categories"
        hint={`What it's for. Choose up to ${MAX_CATEGORIES}; people use these to find your agent.`}
        right={
          <span className="shrink-0 rounded-full bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
            {draft.categories.length}/{MAX_CATEGORIES}
          </span>
        }
      >
        <div className="flex flex-wrap gap-2">
          {AGENT_CATEGORIES.map((c) => {
            const selected = draft.categories.includes(c.id);
            return (
              <Chip
                key={c.id}
                selected={selected}
                disabled={!selected && full}
                onClick={() =>
                  set("categories", selected ? draft.categories.filter((x) => x !== c.id) : [...draft.categories, c.id])
                }
              >
                {c.label}
              </Chip>
            );
          })}
        </div>
      </Section>

      <Section title="Runtime type" hint="How people run it. Pick every one that applies." fromManifest={from.runtime}>
        <div className="flex flex-wrap gap-2">
          {RUNTIMES.map((r) => {
            const selected = draft.runtime.includes(r);
            return (
              <Chip
                key={r}
                selected={selected}
                onClick={() => set("runtime", selected ? draft.runtime.filter((x) => x !== r) : [...draft.runtime, r])}
              >
                {RUNTIME_LABELS[r]}
              </Chip>
            );
          })}
        </div>
      </Section>

      <Section
        title="Installation"
        hint="Optional. The quickest way to get it running, and anything it needs first."
        fromManifest={from.install}
      >
        <div className="space-y-3">
          <input
            value={draft.installCommand}
            onChange={(e) => set("installCommand", e.target.value.slice(0, 200))}
            placeholder="docker compose up"
            aria-label="Install command"
            spellCheck={false}
            className={`${inputCls} font-mono`}
          />
          <input
            value={draft.docsUrl}
            onChange={(e) => set("docsUrl", e.target.value.slice(0, 300))}
            placeholder="https://github.com/owner/repo#readme"
            aria-label="Docs link"
            spellCheck={false}
            className={inputCls}
          />
          <TagInput
            value={draft.prerequisites}
            onChange={(v) => set("prerequisites", v)}
            placeholder="Prerequisites, e.g. Docker 24+ (press Enter)"
            max={10}
          />
        </div>
      </Section>

      <Section title="Models and frameworks" hint="Optional. What it runs on." fromManifest={from.stack}>
        <div className="space-y-3">
          <TagInput
            value={draft.models}
            onChange={(v) => set("models", v)}
            placeholder="Models, e.g. gpt-4o, llama3 (press Enter)"
            max={15}
          />
          <TagInput
            value={draft.frameworks}
            onChange={(v) => set("frameworks", v)}
            placeholder="Frameworks, e.g. langgraph (press Enter)"
            max={15}
          />
        </div>
      </Section>

      <Section
        title="Environment variables"
        hint="Optional. Names only, like OPENAI_API_KEY. Never enter the values."
        fromManifest={from.env}
      >
        <TagInput
          value={draft.env}
          onChange={(v) => set("env", v)}
          placeholder="OPENAI_API_KEY (press Enter)"
          max={30}
          mono
          validate={(s) => (ENV_NAME_RE.test(s) ? null : "Use UPPER_SNAKE_CASE, like OPENAI_API_KEY.")}
        />
      </Section>
    </div>
  );
}
