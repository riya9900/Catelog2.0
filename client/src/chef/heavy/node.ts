// The hand-rolled heavy loop was replaced by the createAgent subgraph in ./agent.ts (middleware: limits, tool runtime
// with timeout + retry, streaming model). Kept as a re-export so old imports keep working.
export { getChefAgent, HARDENED_NOTE } from "./agent";
export type { HeavyEvent } from "../tools/context";
