import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createAgent } from "../src/index.js";

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    passed++;
    console.log(`   ✅ ${label}`);
  } else {
    failed++;
    console.log(`   ❌ ${label}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function start(agent: ReturnType<typeof createAgent>): Promise<{ base: string; server: Server }> {
  return new Promise((resolve) => {
    const server = agent.listen({ port: 0, host: "127.0.0.1", silent: true, handleSignals: false });
    server.on("listening", () => resolve({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server }));
  });
}

const post = (base: string, body: unknown) =>
  fetch(`${base}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });

async function main() {
  console.log("🧪 Feature tests: limits, shutdown, timeouts\n");

  // ─── Limits ───
  console.log("\n1️⃣  Limits...");
  const open = createAgent({ maxTimeoutMinute: 1, name: "Open", async execute() { return { ok: 1 }; } });
  const so = await start(open);
  assert((await post(so.base, { input: { pad: "x".repeat(5000) } })).status === 200, "No limits by default");
  so.server.close();

  const limited = createAgent({ maxTimeoutMinute: 1,
    name: "Limited",
    limits: { maxBodyBytes: 200, rateLimit: { max: 3, windowMs: 60_000 } },
    async execute() { return { ok: 1 }; },
  });
  const sl = await start(limited);
  const big = await post(sl.base, { input: { pad: "x".repeat(1000) } });
  assert(big.status === 413, "Oversized body -> 413");
  assert((await big.json()).error.code === "PAYLOAD_TOO_LARGE", "413 has PAYLOAD_TOO_LARGE code");
  const ok = await post(sl.base, { input: {} });
  assert(ok.status === 200, "Small body passes");
  const third = await post(sl.base, { input: {} });
  const fourth = await post(sl.base, { input: {} });
  assert(third.status === 200 && fourth.status === 429, "4th request in window -> 429");
  assert(fourth.headers.get("retry-after") !== null, "429 has Retry-After");
  sl.server.close();

  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const busy = createAgent({ maxTimeoutMinute: 1,
    name: "Busy",
    limits: { maxConcurrent: 1 },
    async execute() { await gate; return { ok: 1 }; },
  });
  const sb = await start(busy);
  const first = post(sb.base, { input: {} });
  await sleep(50);
  const second = await post(sb.base, { input: {} });
  assert(second.status === 429 && (await second.json()).error.code === "SERVER_BUSY", "Over maxConcurrent -> SERVER_BUSY");
  release();
  assert((await first).status === 200, "First request still completes");
  assert((await post(sb.base, { input: {} })).status === 200, "Slot is released afterwards");
  sb.server.close();

  // ─── Graceful shutdown ───
  console.log("\n2️⃣  Graceful shutdown...");
  const slow = createAgent({ maxTimeoutMinute: 1,
    name: "Slow",
    async execute() { await sleep(300); return { output: { done: true } }; },
  });
  const ss = await start(slow);
  const inflight = post(ss.base, { input: {} });
  await sleep(50);
  const t0 = Date.now();
  const shutdown = slow.shutdown(5000);
  const refused = await post(ss.base, { input: {} });
  assert(refused.status === 503 && (await refused.json()).error.code === "SHUTTING_DOWN", "New runs refused while draining");
  const finished = await inflight;
  assert(finished.status === 200 && (await finished.json()).status === "completed", "In-flight run finishes");
  await shutdown;
  assert(Date.now() - t0 < 2000, "Shutdown returns once idle (no full timeout wait)");
  ss.server.close();

  // ─── Enforced timeout (maxTimeoutMinute) ───
  console.log("\n3️⃣  Timeout enforcement...");
  let threw = "";
  try {
    createAgent({ name: "NoTimeout", async execute() { return {}; } } as any);
  } catch (e) {
    threw = (e as Error).message;
  }
  assert(threw.includes("maxTimeoutMinute missing"), "Missing maxTimeoutMinute throws a clear error");

  // 0.01 min = 600ms; the agent ignores `signal` entirely, so only Promise.race can end the run
  const hang = (extra: object = {}) =>
    createAgent({
      name: "Hang",
      maxTimeoutMinute: 0.01,
      ...extra,
      async execute() { await sleep(5000); return { output: { late: true } }; },
    });

  const hs = await start(hang());
  const tStart = Date.now();
  const timedOut = await (await post(hs.base, { input: {} })).json();
  assert(
    timedOut.status === "failed" && timedOut.error?.code === "EXECUTION_TIMEOUT" && timedOut.error?.retryable === true,
    "Sync JSON: ignored-signal agent fails with retryable EXECUTION_TIMEOUT",
  );
  assert(Date.now() - tStart < 2500, "Sync JSON: returns at the limit, not when the agent finishes");

  const sseRes = await fetch(`${hs.base}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify({ input: {} }),
  });
  const sseText = await sseRes.text();
  assert(sseText.includes("EXECUTION_TIMEOUT") && sseText.includes("task.failed"), "SSE: emits task.failed with EXECUTION_TIMEOUT");
  hs.server.close();

  const longAgent = createAgent({
    name: "ShortDeadline",
    maxTimeoutMinute: 5,
    async execute() { await sleep(5000); return {}; },
  });
  const ls = await start(longAgent);
  const dl = await (await post(ls.base, { input: {}, deadline_ms: Date.now() + 300 })).json();
  assert(dl.error?.code === "EXECUTION_TIMEOUT", "Caller deadline_ms can shorten the limit");
  assert(longAgent.capabilities.max_timeout_seconds === 300, "Manifest advertises maxTimeoutMinute in seconds");
  ls.server.close();

  console.log(`\n${"─".repeat(50)}`);
  if (failed === 0) console.log(`🎉 All ${passed} feature tests passed!`);
  else {
    console.log(`⚠️  ${passed} passed, ${failed} failed`);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Feature tests crashed:", err);
  process.exit(1);
});
