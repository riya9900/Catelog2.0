"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "convex/react";
import { Check, PanelRightOpen, Star, Workflow } from "lucide-react";
import { pipelineSelectionMessage } from "@/chef/tools/selection";
import { api } from "../../../../convex/_generated/api";
import { AgentLogo } from "./agent-logo";
import { usePipelinePanel } from "./chef-pipeline-context";

export type PipePickAgent = {
  slug: string;
  name: string;
  logoUrl?: string;
  ratingAvg: number;
  ratingCount: number;
  models: { id: string; provider?: string }[];
  fit?: string;
};
export type PipePickStep = { role: string; agents: PipePickAgent[] };

/**
 * pipeline_find_agents' picker: one row per step, one pick per row. Confirm sends every pick, in order, with its slug
 * ("Selected for the pipeline: 1. "Lead Scout" (lead-scout) ..."), so Chef builds exactly what was picked.
 * A step with no agent is shown, not hidden, and is left out of the pipeline.
 */
export function PipelinePicker({ steps, onConfirm }: { steps: PipePickStep[]; onConfirm: (message: string) => void }) {
  const [picked, setPicked] = useState<(string | null)[]>(() => steps.map((s) => s.agents[0]?.slug ?? null));
  const [locked, setLocked] = useState(false);
  const chosen = steps.flatMap((s, i) => {
    const a = s.agents.find((x) => x.slug === picked[i]);
    return a ? [{ name: a.name, slug: a.slug }] : [];
  });
  const complete = steps.every((s, i) => s.agents.length === 0 || picked[i]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="flex w-full flex-col gap-3 rounded-xl border border-border/70 bg-neutral-50/40 p-3 dark:border-neutral-800 dark:bg-neutral-950/40"
    >
      <div className="flex items-center gap-2 text-xs font-medium text-foreground">
        <Workflow className="size-3.5 text-violet-600" /> Pick one agent per step
      </div>
      {steps.map((s, i) => (
        <div key={`${i}-${s.role}`} role="radiogroup" aria-label={`Step ${i + 1}: ${s.role}`} className="flex flex-col gap-1.5">
          <span className="px-1 text-[11px] font-medium text-muted-foreground">
            <span className="mr-1.5 inline-flex size-4 items-center justify-center rounded-full bg-violet-100 text-[10px] text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{i + 1}</span>
            <span className="capitalize">{s.role}</span>
          </span>
          {s.agents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-2 text-[11px] text-muted-foreground">No hosted agent found for this step.</p>
          ) : (
            <div className="scrollbar-thin -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1.5">
              {s.agents.map((a) => {
                const on = picked[i] === a.slug;
                return (
                  <button
                    key={a.slug}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={locked && !on}
                    onClick={() => !locked && setPicked((p) => p.map((x, k) => (k === i ? a.slug : x)))}
                    className={`flex w-[230px] shrink-0 snap-start flex-col gap-2 rounded-lg border p-2.5 text-left transition-all ${
                      on ? "border-violet-500/70 bg-white ring-1 ring-violet-500/30 dark:bg-neutral-900" : "border-border/70 bg-white/60 hover:border-foreground/30 dark:bg-neutral-950/40"
                    } ${locked && !on ? "opacity-40" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <AgentLogo name={a.name} logoUrl={a.logoUrl} className="size-7 shrink-0 text-xs" />
                        <span className="truncate text-xs font-medium tracking-tight">{a.name}</span>
                      </div>
                      <span className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${on ? "border-violet-600 bg-violet-600 text-white" : "border-border"}`}>
                        {on && <Check className="size-3" strokeWidth={3} />}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 text-[11px] tabular-nums">
                      <Star className="size-3 fill-amber-400 text-amber-400" strokeWidth={1.5} />
                      {a.ratingAvg.toFixed(1)} <span className="text-muted-foreground">({a.ratingCount})</span>
                    </span>
                    {a.fit && <span className="line-clamp-2 text-[10.5px] leading-snug text-muted-foreground">{a.fit}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
      <div className="flex items-center justify-end gap-2">
        {!locked && <span className="text-[11px] text-muted-foreground">{chosen.length} of {steps.length} steps picked</span>}
        <button
          type="button"
          disabled={!complete || chosen.length === 0 || locked}
          onClick={() => {
            setLocked(true);
            onConfirm(pipelineSelectionMessage(chosen));
          }}
          className="inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground px-3 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
        >
          {locked ? (
            <>
              <Check className="size-3.5" /> Building
            </>
          ) : (
            "Build pipeline"
          )}
        </button>
      </div>
    </motion.div>
  );
}

/** The small inline card for the chat's pipeline: live step count, missing fields, and Open (the panel on the right). */
export function PipelineChip({ pipelineId, runReady }: { pipelineId: string; runReady?: boolean }) {
  const { open, openId } = usePipelinePanel();
  const s = useQuery(api.pipelines.summary, { pipelineId: pipelineId as never });
  const view = s?.ok ? s.pipeline : null;
  const missing = view ? view.steps.reduce((n, st) => n + st.missing.length, 0) : 0;
  const isOpen = openId === pipelineId;
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={() => open(pipelineId)}
      className={`flex w-full max-w-md items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
        runReady && view?.ready ? "border-violet-400/60 bg-linear-to-r from-white to-violet-50 dark:from-white/5 dark:to-violet-500/10" : "border-border/70 bg-neutral-50/40 hover:border-foreground/30 dark:bg-neutral-950/40"
      }`}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">
        <Workflow className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-foreground">{view?.name ?? "Pipeline"}</span>
        <span className="block text-[11px] text-muted-foreground">
          {!view
            ? s === undefined ? "Loading…" : "Not found"
            : `${view.steps.length} step${view.steps.length === 1 ? "" : "s"} · ${
                view.ready ? (view.maxCredits !== null ? `ready · up to ${view.maxCredits} credits` : "ready") : `${missing} field${missing === 1 ? "" : "s"} missing`
              }`}
        </span>
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
        <PanelRightOpen className="size-3.5" /> {isOpen ? "Open" : runReady && view?.ready ? "Run" : "Open"}
      </span>
    </motion.button>
  );
}
