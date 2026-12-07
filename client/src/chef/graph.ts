import { StateGraph, START, END, MemorySaver } from "@langchain/langgraph";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import pg from "pg";
import { ChefGraphState } from "./state";
import { finalizeNode, guardNode } from "./guard/node";
import { instantNode } from "./instant/node";
import { getChefAgent } from "./heavy/agent";
import { hitlNode } from "./hitl/node";

/** The graph itself, independent of where checkpoints live (tests pass an in-memory saver). */
export function buildChefGraph(checkpointer: BaseCheckpointSaver) {
  // guard and instant start together; finalize waits for both and keeps or drops the draft
  return (
    new StateGraph(ChefGraphState)
      .addNode("guard", guardNode)
      .addNode("instant", instantNode)
      .addNode("finalize", finalizeNode)
      // the tool-using agent: a createAgent (ReAct) subgraph with middleware; checkpointed every step
      .addNode("heavy", getChefAgent().graph)
      .addNode("hitl", hitlNode)
      .addEdge(START, "guard")
      .addEdge(START, "instant")
      .addEdge(["guard", "instant"], "finalize")
      // refused or chit-chat turns end here; tasks go on to the agent
      .addConditionalEdges("finalize", (s) => (s.blocked || s.modelKind === "instant" ? END : "heavy"), ["heavy", END])
      // a run proposal pauses in hitl (interrupt) until the human approves or denies
      .addConditionalEdges("heavy", (s) => (s.proposal ? "hitl" : END), ["hitl", END])
      .addEdge("hitl", END)
      .compile({ checkpointer })
  );
}

export type ChefGraph = ReturnType<typeof buildChefGraph>;
export type ChefGraphInfo = {
  graph: ChefGraph;
  checkpointer: "postgres" | "memory";
  /** Why memory was used, when it was. */
  fallbackReason?: string;
  compileMs: number;
  pool: pg.Pool | null;
};

/** How long Postgres gets to answer at boot. */
const PG_CONNECT_TIMEOUT_MS = 6_000;
const isProd = () => process.env.NODE_ENV === "production";
/** Memory checkpoints lose paused approvals and thread memory on restart: only allowed outside production unless forced. */
const memoryAllowed = () => !isProd() || process.env.CHEF_ALLOW_MEMORY === "1";

const withTimeout = <T>(p: Promise<T>, ms: number, what: string) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what} did not answer in ${ms}ms`)), ms))]);

type Saver = { saver: BaseCheckpointSaver; kind: "postgres" | "memory"; fallbackReason?: string; pool: pg.Pool | null };

/** Opens the checkpointer once per process (Postgres when reachable; memory in dev otherwise). */
async function openSaver(): Promise<Saver> {
  const url = process.env.DATABASE_URL;
  let fallbackReason = "DATABASE_URL is not set";
  if (url) {
    const pool = new pg.Pool({
      connectionString: url,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: PG_CONNECT_TIMEOUT_MS,
      keepAlive: true, // Neon and NATs drop silent idle sockets; probes notice it before a checkpoint write does
      keepAliveInitialDelayMillis: 10_000,
      query_timeout: 20_000, // a stuck statement is cancelled instead of holding a connection for ever
      statement_timeout: 20_000,
    });
    // an idle connection that dies emits "error" on the pool; without a listener Node treats it as an uncaught exception
    pool.on("error", (e) => console.error("[chef] checkpointer idle connection error:", e.message));
    try {
      await withTimeout(pool.query("select 1"), PG_CONNECT_TIMEOUT_MS, "Postgres");
      const saver = new PostgresSaver(pool);
      if (isProd()) {
        // production: tables are created at deploy time (pnpm chef:migrate), never on boot
        const { rows } = await pool.query<{ t: string | null }>("select to_regclass('public.checkpoints')::text as t");
        if (!rows[0]?.t) throw new Error("checkpoint tables are missing: run `pnpm chef:migrate` at deploy time");
      } else {
        await withTimeout(saver.setup(), PG_CONNECT_TIMEOUT_MS, "Postgres setup"); // dev convenience, idempotent
      }
      return { saver, kind: "postgres", pool };
    } catch (e) {
      pool.end().catch(() => {});
      fallbackReason = e instanceof Error ? e.message : String(e);
    }
  }
  if (!memoryAllowed()) {
    throw new Error(`[chef] Postgres checkpointer unavailable in production (${fallbackReason}). Set CHEF_ALLOW_MEMORY=1 to run without it.`);
  }
  console.warn(
    `\n[chef] ⚠ USING IN-MEMORY CHECKPOINTS: ${fallbackReason}.\n` +
      "[chef] ⚠ Paused approvals, rewind history and thread memory are lost on every restart. Set DATABASE_URL to fix.\n",
  );
  return { saver: new MemorySaver(), kind: "memory", fallbackReason, pool: null };
}

/**
 * One checkpointer and one graph per server process, kept on globalThis so the instrumentation warm-up and the route
 * handler (separate bundles) share them and hot reloads never open a second pool. In dev the graph is recompiled when
 * this module is reloaded (an edit to any chef file), on the same checkpointer, so history survives the edit.
 */
const g = globalThis as unknown as { __chefSaver?: Promise<Saver>; __chefGraph?: Promise<ChefGraphInfo>; __chefGraphModule?: object };
const MODULE = {};

function saver(): Promise<Saver> {
  g.__chefSaver ??= openSaver().catch((e) => {
    g.__chefSaver = undefined; // retry on the next request
    throw e;
  });
  return g.__chefSaver;
}

async function build(): Promise<ChefGraphInfo> {
  const s = await saver();
  const t = performance.now();
  const graph = buildChefGraph(s.saver);
  return { graph, checkpointer: s.kind, fallbackReason: s.fallbackReason, compileMs: Math.round(performance.now() - t), pool: s.pool };
}

export function getChefGraphInfo(): Promise<ChefGraphInfo> {
  if (!isProd() && g.__chefGraphModule !== MODULE) {
    if (g.__chefGraphModule) console.log("[chef] code changed: recompiling the graph (same checkpointer)");
    g.__chefGraph = undefined;
    g.__chefGraphModule = MODULE;
  }
  g.__chefGraph ??= build().catch((e) => {
    g.__chefGraph = undefined; // retry on the next request
    throw e;
  });
  return g.__chefGraph;
}

export async function getChefGraph(): Promise<ChefGraph> {
  return (await getChefGraphInfo()).graph;
}
