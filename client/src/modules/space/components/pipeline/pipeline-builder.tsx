"use client";

import { cn } from "cn";
import {
  Bot,
  LayoutTemplate,
  PanelRight,
  Play,
  ShieldCheck,
  Shuffle,
  X,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { EmptyPipeline, PipelineCanvas } from "./pipeline-canvas";

export function PipelineBuilder() {
  const [name, setName] = useState("Untitled pipeline");
  const [panelOpen, setPanelOpen] = useState(true);

  return (
    <TooltipProvider>
      <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
        {/* Header */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border px-5">
          <div className="min-w-0">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => !name.trim() && setName("Untitled pipeline")}
              aria-label="Pipeline name"
              className="w-full max-w-sm truncate rounded-md bg-transparent px-1 -mx-1 text-base font-semibold tracking-tight text-foreground outline-none hover:bg-neutral-100 focus:bg-neutral-100 dark:hover:bg-neutral-900 dark:focus:bg-neutral-900"
            />
            <p className="text-xs text-muted-foreground">
              Agent pipeline · each output feeds the next input
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-md border border-border px-2 py-1 font-mono text-[11px] text-muted-foreground sm:inline">
              0 steps · 0 credits
            </span>
            <Button variant="outline" size="sm" disabled>
              Save draft
            </Button>
            <Button size="sm" disabled>
              <Play className="size-3.5" /> Run
            </Button>
            {!panelOpen && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Open templates"
                onClick={() => setPanelOpen(true)}
              >
                <PanelRight className="size-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1">
          <div className="relative min-w-0 flex-1">
            <PipelineCanvas>
              <EmptyPipeline />
            </PipelineCanvas>
            <StepDock />
          </div>

          {panelOpen && <TemplatesPanel onClose={() => setPanelOpen(false)} />}
        </div>
      </div>
    </TooltipProvider>
  );
}

const DOCK_ITEMS = [
  { label: "Agent", icon: Bot, hint: "Add a cloud agent" },
  {
    label: "Mapper",
    icon: Shuffle,
    hint: "Reshape output to fit the next input",
  },
  { label: "Approval", icon: ShieldCheck, hint: "Pause for your review" },
];

/** Bottom-center step picker. Disabled until agents can be added. */
function StepDock() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-10 flex justify-center">
      <div className="pointer-events-auto flex rounded-2xl border border-border bg-white/95 p-1.5 shadow-md backdrop-blur dark:bg-neutral-900/95">
        {DOCK_ITEMS.map((item, i) => (
          <Tooltip key={item.label}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  disabled
                  aria-label={item.label}
                  className={cn(
                    "flex w-24 cursor-not-allowed flex-col items-center gap-1 rounded-xl px-3 py-2 text-neutral-500 dark:text-neutral-400",
                    i > 0 && "border-l border-border rounded-l-none",
                  )}
                />
              }
            >
              <item.icon className="size-[18px]" />
              <span className="text-xs font-medium">{item.label}</span>
            </TooltipTrigger>
            <TooltipContent>{item.hint} · coming soon</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}

function TemplatesPanel({ onClose }: { onClose: () => void }) {
  return (
    <aside className="hidden w-80 shrink-0 flex-col border-l border-border bg-background md:flex">
      <div className="flex h-14 shrink-0 items-center justify-between px-5">
        <h2 className="text-sm font-semibold text-foreground">Templates</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close templates"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 pb-16 text-center">
        <div className="grid size-11 place-items-center rounded-xl border border-dashed border-neutral-300 text-neutral-500 dark:border-neutral-700">
          <LayoutTemplate className="size-5" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">
            No templates yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Ready-made pipelines will show up here.
          </p>
        </div>
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border p-4">
        <Button variant="outline" onClick={onClose}>
          Dismiss
        </Button>
        <Button disabled>Continue</Button>
      </div>
    </aside>
  );
}
