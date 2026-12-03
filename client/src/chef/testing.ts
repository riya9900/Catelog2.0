/**
 * Testing mode (dev only): CHEF_TESTING_MODE=on lets a guest (no session) talk to the chef, so the guard, the agent,
 * the tool queue, timings, failures and retries can be exercised without signing in. Never active in production.
 * Nothing is saved for a testing guest (no Convex identity), and tools that need the signed-in user fail gracefully.
 *
 * Fault injection, only in testing mode, by putting a tag in the message (the tag is removed before the models see it):
 *  #timeout  the first attempt of every tool hangs past its timeout (shows Retry (2/2), then succeeds)
 *  #fail     the first attempt of every tool throws (retry succeeds)
 *  #failall  every attempt of every tool throws (the agent gets a graceful error)
 */
export const isTestingMode = () => process.env.CHEF_TESTING_MODE === "on" && process.env.NODE_ENV !== "production";

export const TESTING_USER_ID = "testing-guest";

export type TestFault = "timeout" | "fail" | "failall" | null;

export function parseTestFault(text: string): { text: string; fault: TestFault } {
  if (!isTestingMode()) return { text, fault: null };
  const m = /#(failall|timeout|fail)\b/i.exec(text);
  if (!m) return { text, fault: null };
  return { text: text.replace(m[0], "").replace(/\s{2,}/g, " ").trim() || text, fault: m[1].toLowerCase() as TestFault };
}
