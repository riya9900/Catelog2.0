import { test } from "node:test";
import assert from "node:assert/strict";
import { nextMode, MODES } from "./mode";
import { MODE_CONFIG, PIPELINE_TOOLS } from "./heavy/modes";
import { PIPELINE_SYSTEM_PROMPT, PIPELINE_ABILITIES } from "./heavy/pipeline-prompt";
import { HEAVY_SYSTEM_PROMPT } from "./heavy/prompt";
import { INSTANT_SYSTEM_PROMPT } from "./instant/prompt";

const sig = (wantsPipeline: boolean, endsPipeline = false) => ({ wantsPipeline, endsPipeline });

test("chef mode: a pipeline request switches, anything else stays", () => {
  assert.equal(nextMode("chef", sig(true)), "pipeline");
  assert.equal(nextMode("chef", sig(false)), "chef");
  // "end" means nothing outside pipeline mode
  assert.equal(nextMode("chef", sig(false, true)), "chef");
});

test("pipeline mode is sticky: edits and replies stay, only a clear exit leaves", () => {
  assert.equal(nextMode("pipeline", sig(false)), "pipeline");
  assert.equal(nextMode("pipeline", sig(true)), "pipeline");
  assert.equal(nextMode("pipeline", sig(false, true)), "chef");
});

test("leaving and asking for a pipeline in one message stays in pipeline mode", () => {
  assert.equal(nextMode("pipeline", sig(true, true)), "pipeline");
});

test("every mode has a config; the pipeline mode never has a tool that runs agents", () => {
  for (const m of MODES) assert.ok(MODE_CONFIG[m].prompt.length > 100);
  assert.equal(MODE_CONFIG.chef.tools, "all");
  assert.deepEqual([...MODE_CONFIG.pipeline.tools], [...PIPELINE_TOOLS]);
  for (const banned of ["propose_run", "find_skills", "list_my_runs", "get_run_results"]) assert.ok(!PIPELINE_TOOLS.includes(banned as never));
});

test("the pipeline prompt promises only what exists and states the key rules", () => {
  assert.equal(PIPELINE_ABILITIES.length, PIPELINE_TOOLS.length + 1); // one line per tool, plus the stage ordering
  assert.match(PIPELINE_SYSTEM_PROMPT, /Never say or imply that a pipeline was created/);
  assert.match(PIPELINE_SYSTEM_PROMPT, /at most ONE question per turn/);
  assert.match(PIPELINE_SYSTEM_PROMPT, /Never invent or guess an agent name/);
  for (const t of PIPELINE_TOOLS) assert.ok(PIPELINE_SYSTEM_PROMPT.includes(t), `${t} is described`);
});

test("the turn note announces a switch once and then only reminds", () => {
  const on = MODE_CONFIG.pipeline.note({ modeChanged: true });
  const stay = MODE_CONFIG.pipeline.note({ modeChanged: false });
  assert.match(on, /Cooking mode activated/);
  assert.match(on, /what they can ask/);
  assert.match(stay, /do not announce/);
  assert.match(MODE_CONFIG.chef.note({ modeChanged: true }), /back to normal chat/);
  assert.equal(MODE_CONFIG.chef.note({ modeChanged: false }), "");
});

test("normal Chef's prompt names all six tools and tells it to offer next steps", () => {
  for (const t of ["find_agents", "find_skills", "get_agent_details", "propose_run", "list_my_runs", "get_run_results"]) {
    assert.ok(HEAVY_SYSTEM_PROMPT.includes(t), `${t} is in the Chef prompt`);
  }
  assert.match(HEAVY_SYSTEM_PROMPT, /End almost every reply with one short, specific offer of help/);
  assert.match(HEAVY_SYSTEM_PROMPT, /list your abilities in plain words/);
});

test("the three prompts are different and each knows its own job", () => {
  assert.notEqual(HEAVY_SYSTEM_PROMPT, PIPELINE_SYSTEM_PROMPT);
  assert.match(INSTANT_SYSTEM_PROMPT, /6 things/);
  assert.match(INSTANT_SYSTEM_PROMPT, /Find skills/);
  // normal Chef may run agents; cooking mode may not
  assert.match(HEAVY_SYSTEM_PROMPT, /propose_run tool/);
  assert.doesNotMatch(PIPELINE_SYSTEM_PROMPT, /call propose_run/i);
});
