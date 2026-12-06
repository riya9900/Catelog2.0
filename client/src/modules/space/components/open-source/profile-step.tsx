"use client";

import React from "react";
import { Check } from "lucide-react";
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
  /** Free-text setup instructions, in the developer's own words. */
  setupGuide: string;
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
    setupGuide: "",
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
  return null;
}

const inputCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-background px-3 text-sm text-foreground shadow-2xs outline-none transition-all placeholder:text-zinc-500 focus:border-foreground focus:ring-2 focus:ring-foreground/10 dark:border-zinc-700 dark:placeholder:text-zinc-400";

function Section({
  title,
  hint,
  right,
  children,
}: {
  title: string;
  hint: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-3 border-b border-border pb-6 last:border-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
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
          ? "border-foreground bg-muted"
          : "border-border bg-card hover:border-foreground/40 hover:bg-muted"
      }`}
    >
      {selected && <Check className="size-3 text-foreground" strokeWidth={3} />}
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

  return (
    <div className="min-w-0 space-y-6 pb-2">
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

      <Section title="Name and tagline" hint="How your agent appears in search results.">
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
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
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

      <Section title="Runtime type" hint="How people run it. Pick every one that applies.">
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

      <Section title="Installation" hint="Optional. Explain in clear words how someone sets it up and runs it.">
        <div className="space-y-3">
          <input
            value={draft.installCommand}
            onChange={(e) => set("installCommand", e.target.value.slice(0, 200))}
            placeholder="Quick start command, e.g. docker compose up"
            aria-label="Install command"
            spellCheck={false}
            className={`${inputCls} font-mono`}
          />
          <div className="relative">
            <textarea
              value={draft.setupGuide}
              onChange={(e) => set("setupGuide", e.target.value.slice(0, 2000))}
              placeholder={"Write the steps in plain words, for example:\n1. Clone the repository\n2. Copy .env.example to .env and add your keys\n3. Run docker compose up"}
              aria-label="Setup instructions"
              rows={6}
              className="w-full resize-y rounded-lg border border-zinc-300 bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground shadow-2xs outline-none transition-all placeholder:text-zinc-500 focus:border-foreground focus:ring-2 focus:ring-foreground/10 dark:border-zinc-700 dark:placeholder:text-zinc-400"
            />
            <span className="pointer-events-none absolute bottom-2 right-3 bg-background text-[11px] font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
              {draft.setupGuide.length}/2000
            </span>
          </div>
        </div>
      </Section>

      <Section title="Models and frameworks" hint="Optional. What it runs on.">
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
