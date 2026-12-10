# Pipeline Agent (Cooking mode)

Chef builds, edits, runs and stops agent pipelines from the chat. Build it **one phase at a time**. Don't start a phase until the previous one passes its check.

---

## Architecture (short)

**Chef doesn't hand the job to a separate subagent. Chef switches mode.**

- The heavy agent's state gets `mode: "chef" | "pipeline"` and `pipelineId`.
- In normal mode Chef gets one extra tool, `build_pipeline(goal)`. It switches to `mode = "pipeline"` (a `Command` update plus a `ToolMessage`).
- A `pipelineMode` middleware (`wrapModelCall`) reads the mode:
  - `chef` → Chef prompt and Chef tools.
  - `pipeline` → pipeline prompt, the six `pipeline_*` tools, and a short "current pipeline" note.
- `pipeline_done` switches back to `chef`.
- **The pipeline lives in Convex (`pipelines` table)**, the same document the builder page edits. Graph state holds only its id.
- **Runs use the server pipeline we already built:** `temporal.startPipeline` and `pipelineRuns.cancel` (Temporal parent workflow, one credit hold, per-step charge).
- **Only the user's click on Run spends credits.** Chef can build, edit and stop, but never start a run.

### Why this is right
- The user talks to the same agent the whole time, and it keeps the full chat history. No relaying messages between agents, no lost context.
- A "subagent as a tool" only reports back to the main agent and starts fresh on every call. That fits one-shot background jobs, not a back-and-forth like "which agent? what region? run it".
- Building a pipeline is a multi-step conversation with the user. That is exactly the case "state-driven handoff in one agent" is meant for.
- One saved pipeline document means the chat and the builder never drift apart.

### Used in industry
- **LangChain v1, multi-agent "Handoffs":** the docs recommend *one agent + middleware that swaps prompt and tools from a state field* for most handoffs, and for flows where the agent talks directly to the user across steps. The other patterns are for something else: *Subagents* (main agent calls helpers as tools; they return to the main agent, not the user) and *Deep Agents* subagents (stateless, one-shot).
- **Anthropic engineering:** *Building effective agents* says the most successful teams used simple, composable patterns, not complex frameworks. *Writing effective tools for agents* says: few tools that each do a whole job, human-readable results (names, not ids), errors that say how to fix them.
- **OpenAI Agents SDK:** uses the same "handoff" idea, where control moves to a specialist that then talks to the user.
- **Human approval before spending money:** the same approval pattern Chef already uses for `propose_run`.

---

## Tools (pipeline mode only)

| Tool | Does | Spends credits |
|---|---|---|
| `pipeline_find_agents({steps:[{role, query}]})` | One search per step. Hosted agents only. Step 2 onward is ranked by fit with the previous step's output (`compat()`). Picker cards, one section per step. | No |
| `pipeline_edit({ops:[add/remove/move/replace/rename]})` | Several changes in one call. Creates the pipeline if none exists. Connects each new step to the previous output automatically. Returns steps, connections, missing fields and max credits. | No |
| `pipeline_set_inputs({step, values})` | Fills fields from what the user said, checked against the agent's input schema. Returns what's still missing. | No |
| `pipeline_run()` | Shows **Run · up to X credits** on the card and pauses the turn. The user's click starts it. | Only on click |
| `pipeline_stop()` | Cancels the running pipeline. | No |
| `pipeline_results({detail})` | Per-step status, credits charged and a short output, so Chef can summarize. | No |

Rules for every tool: names not ids, short replies, errors that say what to fix, a `plan` line first (as in Chef today).

---

## UI

- **Cooking mode badge:** when the mode switches, the agent trace shows a "🍳 Cooking mode activated" badge (and "Back to Chef" when it switches back).
- **Split view:** once the first pipeline edit lands, the pipeline panel opens on the right and the chat moves left, about 40/60.
- **The right panel** is the live pipeline (the same canvas as the builder, from Convex):
  - steps with their connected fields
  - missing fields as inputs
  - max credits
  - Run/Stop
  - per-step status, credits and trace
- **The user can type into the panel or answer Chef.** Both write the same document.
- **Inline in the chat** there's only a small summary card ("2 steps · 1 field missing · Open"). The full view stays in the panel.
- **When a run finishes,** a note is posted to the chat and Chef summarizes the results.

---

## Phases (do in order)

### Phase 1: Convex
- [x] `pipelines.applyOps(pipelineId?, ops)`: add/remove/move/replace/rename, auto-connects inputs with `compat()`, validates.
- [x] `pipelines.setInputs(pipelineId, stepId, values)`: types them with `coerceManual`, returns what's still missing.
- [x] `pipelines.summary(pipelineId)`: short, readable text plus structured data.
- [x] `chatId` on `pipeline_runs`; on finish, post a run-end note to the chat (as single runs do).
- **Check:** unit tests for add/remove/move, auto-connect, missing fields, ownership.

### Phase 2: Chef mode switch
- [ ] State: `mode`, `pipelineId`.
- [ ] `build_pipeline` tool (switch to pipeline mode) and `pipeline_done` (switch back).
- [ ] `pipelineMode` middleware: prompt, tools and the "current pipeline" note per mode.
- [ ] Pipeline prompt: when to search, when to ask (at most one question per turn, only for required fields), never invent agents, never say a run started.
- [ ] Trace event `{t: "mode", mode}` for the badge.
- **Check:** the 8 tests below switch mode correctly (switch only, tools can be stubs).

### Phase 3: Pipeline tools
- [ ] The six tools in their own file, plus timeouts and retries in `TOOL_POLICY`.
- [ ] `pipeline_find_agents` reuses the find-agents search plus `pipeline.candidates` ranking.
- [ ] `pipeline_run` doesn't start anything: it shows the Run button and ends the turn.
- **Check:** tests 1, 2, 5 end to end with demo agents (Lead Scout, outreach).

### Phase 4: UI
- [ ] Split view with the pipeline panel on the right (reuse the builder canvas, step cards and Run/Stop).
- [ ] Cooking mode badge in the trace; small summary card in the chat.
- [ ] Panel follows `pipelineId` live; survives a refresh.
- **Check:** build → fill → run → stop → refresh mid-run → results summary.

### Phase 5: Evals and polish
- [ ] Add the test set below to the Chef evals (switching, tool order, fields filled, never auto-runs).
- [ ] When no agent exists for a step: say which step and suggest the closest one, never fake it.
- **Check:** all tests pass 3 runs in a row.

---

## Out of scope (v1)
Parallel branches · Chef choosing agents without the user · editing a pipeline while it runs · Chef starting a run · file inputs.

---

## AGENT PIPELINE TEST

Expected for every test: **switches to Cooking mode**, searches one role per step, shows picker cards, builds the pipeline after the user confirms, fills inputs from the prompt, asks only for missing required fields, and **does not run until the user clicks Run**.

| # | Prompt | Expected steps | Inputs taken from the prompt |
|---|---|---|---|
| 1 | Find 50 SaaS startups and use the best outreach agent to prepare personalized emails for them. | lead finder → outreach | target: SaaS startups, count: 50 |
| 2 | Hey, let's combine the lead finder and email outreach agents. Find potential customers and prepare an outreach campaign. | lead finder → email outreach | asks: what business / target market |
| 3 | I need more clients for my web development agency. Find businesses that might need a new website and create personalized outreach messages. | lead finder → outreach | target: businesses needing a website, offer: web development |
| 4 | I run a digital marketing agency. Find 30 e-commerce businesses in the US, identify their marketing gaps using a research agent, score their potential as customers, and prepare personalized proposals for the top 10. | lead finder → research → scoring → proposal writer (4 steps) | count: 30, market: e-commerce, region: US, top: 10. A missing agent for a step is reported, not faked |
| 5 | Can we put the lead generation agent and cold email agent together? I want the entire process handled in one workflow. | lead gen → cold email | asks: target |
| 6 | Search for recently funded startups, identify their founders, and prepare relevant partnership pitches. | funding/lead finder → founder finder → pitch writer | target: recently funded startups |
| 7 | Develop an end-to-end B2B prospecting pipeline targeting early-stage SaaS companies. | lead finder → enrich/research → outreach | target: early-stage SaaS, B2B |
| 8 | Combine the Web Research, Competitor Analysis, and Report Writing agents. Research the top 10 competitors in the AI SaaS industry and generate a comparison report. | web research → competitor analysis → report | industry: AI SaaS, top: 10 |

### Must NOT switch (stay normal Chef)
- "Run the lead finder for dental clinics" → `propose_run`, one agent.
- "Compare Lead Scout and LeadFinder" → `get_agent_details`.
- "Find me a research agent" → `find_agents`.
- "What did my last run produce?" → `get_run_results`.

### Inside Cooking mode
- "Remove the second step" → `pipeline_edit` remove.
- "Use 20 leads instead" → `pipeline_set_inputs`.
- "Run it" → Run button shown, nothing starts.
- "Stop it" (while running) → `pipeline_stop`.
- "What did it find?" (after a run) → `pipeline_results` + a summary.
- "Thanks, that's all" → `pipeline_done`, badge shows "Back to Chef".
