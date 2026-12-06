import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createAgent } from "../src/index.js";

let failed = 0;
function assert(ok: boolean, label: string) {
  if (!ok) failed++;
  console.log(`   ${ok ? "✅" : "❌"} ${label}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SECRET = "cat_sec_live_controltest0000000000000000000000";

function start(agent: ReturnType<typeof createAgent>): Promise<{ base: string; server: Server }> {
  return new Promise((resolve) => {
    const server = agent.listen({ port: 0, host: "127.0.0.1", silent: true, handleSignals: false });
    server.on("listening", () => resolve({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server }));
  });
}

const auth = { Authorization: `Bearer ${SECRET}` };
const run = (base: string, runId: string, accept = "application/json") =>
  fetch(`${base}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: accept, "X-Marketplace-Run-Id": runId, ...auth },
    body: JSON.stringify({ input: {} }),
  });
const control = (base: string, path: string, body: unknown = {}, headers: Record<string, string> = auth) =>
  fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

async function main() {
  console.log("🧪 Stop + kill switch\n");

  // The agent ignores ctx.signal on purpose: stop/kill must still end the run.
  const agent = createAgent({
    name: "Control test",
    maxTimeoutMinute: 1,
    secretKey: SECRET,
    publicKey: "cat_pub_live_controltest000000000000000000000",
    async execute() { await sleep(5000); return { output: { late: true } }; },
  });
  const { base, server } = await start(agent);

  console.log("1️⃣  stop one run");
  const p1 = run(base, "run-a");
  await sleep(80);
  assert(agent.activeRunIds.includes("run-a"), "run is listed as active");
  const stopped = await control(base, "/stop", { run_id: "run-a", reason: "owner pressed stop" });
  assert(stopped.status === 200 && (await stopped.json()).stopped === true, "POST /stop -> stopped: true");
  const r1 = await (await p1).json();
  assert(r1.status === "canceled" && r1.error?.code === "TASK_CANCELED", "run ends as canceled / TASK_CANCELED");
  assert(r1.error?.message === "owner pressed stop", "reason is passed through");
  assert(!agent.activeRunIds.includes("run-a"), "run no longer active");
  assert((await control(base, "/stop", { run_id: "run-a" })).status === 404, "stopping a finished run -> 404");
  assert((await control(base, "/stop", {})).status === 400, "missing run_id -> 400");

  console.log("\n2️⃣  stop over SSE");
  const sse = run(base, "run-b", "text/event-stream");
  await sleep(80);
  assert(agent.stop("run-b", "api stop") === true, "agent.stop() returns true");
  const text = await (await sse).text();
  assert(text.includes("event: task.failed") && text.includes("TASK_CANCELED"), "SSE emits task.failed TASK_CANCELED");
  assert(agent.stop("run-b") === false, "agent.stop() on a finished run returns false");

  console.log("\n3️⃣  auth");
  assert((await control(base, "/stop", { run_id: "x" }, {})).status === 401, "no credentials -> 401");
  assert((await control(base, "/kill", {}, { Authorization: "Bearer cat_pub_live_controltest000000000000000000000" })).status === 403, "public key cannot kill -> 403");
  assert((await control(base, "/kill", {}, { Authorization: "Bearer cat_sec_live_wrong" })).status === 401, "wrong secret -> 401");

  console.log("\n4️⃣  kill switch");
  const p2 = run(base, "run-c");
  const p3 = run(base, "run-d");
  await sleep(80);
  const killed = await (await control(base, "/kill", { reason: "compromised" })).json();
  assert(killed.killed === true && killed.stopped_runs.length === 2, "POST /kill stops every active run");
  assert((await (await p2).json()).status === "canceled" && (await (await p3).json()).status === "canceled", "both runs canceled");
  assert(agent.isKilled === true, "agent.isKilled is true");
  const refused = await run(base, "run-e");
  const refusedBody = await refused.json();
  assert(refused.status === 503 && refusedBody.error?.code === "AGENT_KILLED", "new runs refused with 503 AGENT_KILLED");
  assert(refusedBody.error?.message === "compromised", "refusal carries the kill reason");
  assert((await fetch(`${base}/health`)).status === 200, "/health stays up while killed");

  console.log("\n5️⃣  revive");
  const revived = await (await control(base, "/revive")).json();
  assert(revived.killed === false && agent.isKilled === false, "POST /revive clears the kill switch");
  const p4 = run(base, "run-f");
  await sleep(80);
  assert(agent.activeRunIds.includes("run-f"), "agent accepts runs again");
  assert(JSON.stringify(agent.stopAll("bye")) === JSON.stringify(["run-f"]), "agent.stopAll() stops active runs");
  await p4;

  console.log("\n6️⃣  kill() from code");
  agent.kill("manual");
  assert(agent.isKilled === true, "agent.kill() turns the switch on");
  agent.revive();
  assert(agent.isKilled === false, "agent.revive() turns it off");

  server.close();
  if (failed) {
    console.log(`\n❌ ${failed} failed`);
    process.exit(1);
  }
  console.log("\n✅ passed");
  process.exit(0);
}

main();
