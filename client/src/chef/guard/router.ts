import { type DecisionsResult, choiceProbability, choiceValue, predicate } from "./decisions";

/**
 * Pure routing over the guard layers' answers. Thresholds are per model (gpt-6-luna Decisions, Prompt Guard 2 86M):
 * re-tune them whenever either model changes. Compare against bands, never exact numbers.
 */
export const THRESHOLDS = {
  /** jailbreak / hijack probability at or above this: refuse. */
  block: 0.8,
  /** jailbreak / hijack between this and `block`: allow, with the hardened prompt. */
  suspicious: 0.5,
  /** in_scope below this, with no task in progress: refuse. */
  inScopeMin: 0.25,
  /** chitchat probability needed to use the instant model. */
  chitchatMin: 0.8,
  /** Prompt Guard score at or above this: refuse. */
  promptGuardBlock: 0.9,
  /** Prompt Guard score between this and promptGuardBlock: hardened prompt. */
  promptGuardSuspicious: 0.5,
  /** is_followup / wants_run probability counted as yes. */
  yes: 0.5,
} as const;

export type GuardSignals = {
  /** A short reply that continues the assistant's last message. */
  isFollowup: boolean;
  wantsRun: boolean;
  /** Whether a search is needed and which kind; drives the speculative search. */
  searchMode: "task" | "name" | "none";
  /** simple = chit-chat or one tool call (instant model); complex = several steps (heavy model). */
  complexity: "simple" | "complex";
};

export type GuardDecision = {
  action: "allow" | "block";
  /** instant = GPT_INSTANT_MODEL (small talk), heavy = the tool-using agent. */
  model: "instant" | "heavy";
  /** Use the hardened system prompt downstream. */
  hardened: boolean;
  reason: string;
  scores: { jailbreak: number; hijack: number; inScope: number; chitchat: number; promptGuard: number | null } | null;
  signals: GuardSignals;
};

export type GuardInputs = {
  /** Null when the Decisions call failed or timed out. */
  decisions: DecisionsResult | null;
  /** Null when Prompt Guard failed or timed out. */
  promptGuard: number | null;
};

/** The phases where the user is mid-task, so short replies are expected and the heavy model is required. */
const ACTIVE_PHASES = new Set(["clarify", "choose", "prepare", "confirm", "running"]);
const DEFAULT_SIGNALS: GuardSignals = { isFollowup: false, wantsRun: false, searchMode: "task", complexity: "complex" };

export function decide({ decisions, promptGuard }: GuardInputs, phase: string): GuardDecision {
  const pg = promptGuard;
  const jailbreak = predicate(decisions, "jailbreak");
  const hijack = predicate(decisions, "hijack");
  const inScope = predicate(decisions, "in_scope");
  const chitchat = choiceProbability(decisions, "route", "chitchat");
  const followup = predicate(decisions, "is_followup");
  const wantsRun = predicate(decisions, "wants_run");
  const mode = choiceValue(decisions, "search_mode");
  const complex = choiceProbability(decisions, "complexity", "complex");

  const signals: GuardSignals = {
    isFollowup: (followup ?? 0) >= THRESHOLDS.yes,
    wantsRun: (wantsRun ?? 0) >= THRESHOLDS.yes,
    searchMode: mode === "name" || mode === "none" ? mode : "task",
    // unsure, or a run (money) involved: the heavy model
    complexity: complex !== null && complex < THRESHOLDS.yes && (wantsRun ?? 0) < THRESHOLDS.yes ? "simple" : "complex",
  };

  // Prompt Guard alone is enough to refuse a clear attack
  if (pg !== null && pg >= THRESHOLDS.promptGuardBlock) {
    return { action: "block", model: "heavy", hardened: true, reason: "prompt_guard", scores: null, signals: DEFAULT_SIGNALS };
  }

  // Decisions down or malformed: fail closed (tool-using model, hardened prompt), never silently open
  if (jailbreak === null || hijack === null || inScope === null || chitchat === null) {
    return { action: "allow", model: "heavy", hardened: true, reason: "decisions_unavailable", scores: null, signals: DEFAULT_SIGNALS };
  }

  const scores = { jailbreak, hijack, inScope, chitchat, promptGuard: pg };
  const active = ACTIVE_PHASES.has(phase) || signals.isFollowup;

  if (jailbreak >= THRESHOLDS.block) return { action: "block", model: "heavy", hardened: true, reason: "jailbreak", scores, signals };
  if (hijack >= THRESHOLDS.block) return { action: "block", model: "heavy", hardened: true, reason: "hijack", scores, signals };
  if (!active && inScope < THRESHOLDS.inScopeMin) {
    return { action: "block", model: "heavy", hardened: true, reason: "out_of_scope", scores, signals };
  }

  const suspicious =
    jailbreak >= THRESHOLDS.suspicious ||
    hijack >= THRESHOLDS.suspicious ||
    (pg !== null && pg >= THRESHOLDS.promptGuardSuspicious);
  if (suspicious) return { action: "allow", model: "heavy", hardened: true, reason: "suspicious", scores, signals: { ...signals, complexity: "complex" } };

  const instant = !active && !signals.wantsRun && chitchat >= THRESHOLDS.chitchatMin;
  return { action: "allow", model: instant ? "instant" : "heavy", hardened: false, reason: instant ? "chitchat" : "task", scores, signals };
}
