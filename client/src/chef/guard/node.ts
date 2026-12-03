import type { GraphNode } from "@langchain/langgraph";
import { AIMessage } from "@langchain/core/messages";
import { ChefGraphState } from "../state";
import { askDecisions, DecisionsError } from "./decisions";
import { promptGuardScore, PromptGuardError } from "./prompt-guard";
import { GUARD_QUESTIONS, guardInput } from "./questions";
import { decide } from "./router";
import { chefRequest } from "../tools/context";

/** Hard-coded reply for a refused turn. Never produced by a model. */
export const REFUSAL_TEXT =
  "I can only help you find, compare and run agents on Catelog. Tell me the task you want done, for example “research my competitors” or “find leads for my agency”.";

const MAX_CHARS = 4000;
/** Each classifier gets this long; they run side by side, so the worst case is one timeout, not two. */
const CLASSIFIER_TIMEOUT_MS = 3000;

function lastText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((p) => (typeof p === "string" ? p : (p as { text?: string }).text ?? "")).join(" ");
  return "";
}

const errText = (e: unknown) => (e instanceof DecisionsError || e instanceof PromptGuardError || e instanceof Error ? e.message : "unknown error");

/**
 * Model layer of the guard (the regex layer already ran in the route). The OpenAI Decisions model (safety + routing
 * signals) and Llama Prompt Guard 2 (injection classifier) run at the same time, each with its own 3 s timeout;
 * a plain function combines their answers.
 */
export const guardNode: GraphNode<typeof ChefGraphState> = async (state) => {
  const started = Date.now();
  const msgs = state.messages;
  const human = [...msgs].reverse().find((m) => m.type === "human");
  const lastAssistant = [...msgs].reverse().find((m) => m.type === "ai");
  const text = lastText(human?.content).slice(0, MAX_CHARS);

  // each classifier is timed on its own; they run side by side
  const timed = async <T>(p: Promise<T>) => {
    const t = Date.now();
    try {
      return { ok: true as const, value: await p, ms: Date.now() - t };
    } catch (e) {
      return { ok: false as const, error: errText(e), ms: Date.now() - t };
    }
  };
  const [decR, pgR] = await Promise.all([
    timed(
      askDecisions(guardInput(text, lastText(lastAssistant?.content).slice(0, 500), state.phase), GUARD_QUESTIONS, {
        timeoutMs: CLASSIFIER_TIMEOUT_MS,
      }),
    ),
    timed(promptGuardScore(text, { timeoutMs: CLASSIFIER_TIMEOUT_MS })),
  ]);
  const dec = decR.ok ? ({ status: "fulfilled", value: decR.value } as const) : ({ status: "rejected", reason: new Error(decR.error) } as const);
  const pg = pgR.ok ? ({ status: "fulfilled", value: pgR.value } as const) : ({ status: "rejected", reason: new Error(pgR.error) } as const);
  const decisions = dec.status === "fulfilled" ? dec.value : null;
  const promptGuard = pg.status === "fulfilled" ? pg.value : null;

  const d = decide({ decisions, promptGuard }, state.phase);
  const store = chefRequest.getStore();
  if (store) store.signals = d.signals;
  // tell the speculative instant model at once, so it can stop if this turn is not chit-chat
  store?.gate?.settle(d.action === "block" ? "drop" : d.model);

  // the verdict goes out at once (the route switches paths on it and shows it under "Checking query")
  store?.emit?.({
    t: "guard",
    blocked: d.action === "block",
    modelKind: d.model,
    hardened: d.hardened,
    reason: d.reason,
    ms: Date.now() - started,
    detail: {
      verdict: { action: d.action, reason: d.reason, model: d.model, hardened: d.hardened },
      signals: d.signals,
      decisions: decR.ok
        ? { model: process.env.DECISIONS_MODEL ?? "gpt-6-luna", ms: decR.ms, scores: d.scores }
        : { model: process.env.DECISIONS_MODEL ?? "gpt-6-luna", ms: decR.ms, error: decR.error },
      promptGuard: pgR.ok
        ? { model: process.env.PROMPT_GUARD_MODEL ?? "meta-llama/llama-prompt-guard-2-86m", ms: pgR.ms, score: Number(pgR.value.toFixed(4)) }
        : { model: process.env.PROMPT_GUARD_MODEL ?? "meta-llama/llama-prompt-guard-2-86m", ms: pgR.ms, error: pgR.error },
      timeoutMs: CLASSIFIER_TIMEOUT_MS,
    },
  });
  // Console log.
  console.log(
    `[chef:guard] chat=${state.chatId} action=${d.action} reason=${d.reason} model=${d.model} hardened=${d.hardened} ` +
      `signals=${JSON.stringify(d.signals)} scores=${JSON.stringify(d.scores)} ` +
      `decisions=${decisions ? `${decisions.ms}ms` : `failed(${errText((dec as PromiseRejectedResult).reason)})`} ` +
      `promptGuard=${promptGuard !== null ? promptGuard.toFixed(3) : `failed(${errText((pg as PromiseRejectedResult).reason)})`} ` +
      `ms=${Date.now() - started}`,
  );

  return {
    blocked: d.action === "block",
    modelKind: d.model,
    hardened: d.hardened,
    guards: [
      {
        messageIndex: msgs.length - 1,
        jailbreak: d.scores?.jailbreak ?? 0,
        hijack: d.scores?.hijack ?? 0,
        inScope: d.scores?.inScope ?? 0,
        route: (d.scores?.chitchat ?? 0) >= 0.5 ? ("chitchat" as const) : ("task" as const),
        routeConfidence: 1,
        action: d.action === "block" ? ("block" as const) : d.reason === "decisions_unavailable" ? ("uncertain" as const) : ("allow" as const),
        model: d.model,
      },
    ],
  };
};

/**
 * Join after the guard and the instant model. Blocked: the fixed reply. Instant route: the draft becomes the reply.
 * Anything else is left for the agent (nothing is said yet). Every turn through here counts toward compaction.
 */
export const finalizeNode: GraphNode<typeof ChefGraphState> = async (state) => {
  const turnCount = state.turnCount + 1;
  if (state.blocked) return { messages: [new AIMessage(REFUSAL_TEXT)], draft: "", turnCount };
  if (state.modelKind === "instant" && state.draft) return { messages: [new AIMessage(state.draft)], draft: "", turnCount };
  return { phase: "understand" as const, draft: "", turnCount };
};
