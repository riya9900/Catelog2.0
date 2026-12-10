import type { Mode } from "../mode";
import { HEAVY_SYSTEM_PROMPT } from "./prompt";
import { PIPELINE_CAN_ASK, PIPELINE_SYSTEM_PROMPT } from "./pipeline-prompt";

/**
 * What changes with the mode: the system prompt, the tools the model may call, and one extra note for the turn.
 * Read by the agent's model middleware on every model call. One table, so adding a mode (or a pipeline tool) is a
 * change in one place.
 */
export type TurnFacts = {
  /** The mode changed on this very message. */
  modeChanged: boolean;
};

export type ModeConfig = {
  prompt: string;
  /** Tool names the model may call in this mode, or "all". */
  tools: readonly string[] | "all";
  /** Extra per-turn note, appended after the history (the cached prefix stays stable). Empty for none. */
  note: (f: TurnFacts) => string;
};

/** Read-only tools: cooking mode searches and compares, it never runs an agent (no propose_run). */
export const PIPELINE_TOOLS = ["find_agents", "get_agent_details"] as const;

export const MODE_CONFIG: Record<Mode, ModeConfig> = {
  chef: {
    prompt: HEAVY_SYSTEM_PROMPT,
    tools: "all",
    note: ({ modeChanged }) =>
      modeChanged
        ? "The user just left pipeline mode and is back to normal chat. Say so in one short sentence, then answer their message as usual."
        : "",
  },
  pipeline: {
    prompt: PIPELINE_SYSTEM_PROMPT,
    tools: PIPELINE_TOOLS,
    note: ({ modeChanged }) =>
      modeChanged
        ? "You have just switched into pipeline (cooking) mode on this message; the user already sees a \"Cooking mode activated\" badge. " +
          "Open with one short friendly sentence saying you will help them build the pipeline, then handle their message. " +
          `End your reply with one line telling them what they can ask you here: ${PIPELINE_CAN_ASK}.`
        : "You are in pipeline (cooking) mode. Keep working on the user's pipeline; do not announce the mode again.",
  },
};
