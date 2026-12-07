import { z } from "zod";
import { chefAuth } from "@/chef/gate";
import { compactionInFlight, isSummarizing } from "@/chef/context/compact";

/**
 * UI only: tells the browser whether this chat's background compaction is writing its summary, so it can show a small
 * "compacting" chip. Nothing is saved or sent to the agent. It waits server-side (in this process) instead of the
 * browser polling:
 *   ?phase=start  waits until the summary starts (answers false early if the compaction run ends with nothing to do, or after 30s)
 *   ?phase=end    waits until the summary is done (at most 50s)
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function GET(req: Request, { params }: { params: Promise<{ chatId: string }> }) {
  const { chatId } = await params;
  if (!z.string().uuid().safeParse(chatId).success) return Response.json({ error: "Bad request" }, { status: 400 });
  const gate = await chefAuth();
  if (!gate.ok) return gate.response;
  const threadId = `${gate.userId}:${chatId}`;
  const phase = new URL(req.url).searchParams.get("phase") === "end" ? "end" : "start";

  if (phase === "start") {
    const until = Date.now() + 30_000;
    let sawRun = false;
    while (!isSummarizing(threadId) && Date.now() < until && !req.signal.aborted) {
      if (compactionInFlight(threadId)) sawRun = true;
      else if (sawRun) break; // the run came and went without summarising: nothing was due
      await sleep(250);
    }
    return Response.json({ running: isSummarizing(threadId) });
  }

  const until = Date.now() + 50_000;
  while (isSummarizing(threadId) && Date.now() < until && !req.signal.aborted) await sleep(300);
  return Response.json({ running: isSummarizing(threadId) });
}
