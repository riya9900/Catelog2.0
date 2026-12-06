export const PROTOCOL_VERSION = "1.0.0";

// ─────────────────────────────────────────────────
//  Error Codes
// ─────────────────────────────────────────────────

export type ErrorCode =
  | "AUTH_INVALID_SIGNATURE"
  | "AUTH_TIMESTAMP_OUT_OF_BOUNDS"
  | "AUTH_REPLAY_DETECTED"
  | "AUTH_MISSING_KEY"
  | "AUTH_INVALID_KEY"
  | "INVALID_INPUT"
  | "MODEL_RATE_LIMIT"
  | "UPSTREAM_TIMEOUT"
  | "EXECUTION_TIMEOUT"
  | "INTERNAL_CRASH"
  | "TOOL_FAILURE"
  | "TASK_CANCELED"
  | "TASK_INTERRUPTED"
  | "RATE_LIMITED"
  | "SERVER_BUSY"
  | "SHUTTING_DOWN"
  | "PAYLOAD_TOO_LARGE"
  | "NOT_FOUND";

export interface StructuredError {
  code: ErrorCode | string;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}

// ─────────────────────────────────────────────────
//  Task Lifecycle States (A2A compatible)
// ─────────────────────────────────────────────────

export type TaskState =
  | "working"
  | "completed"
  | "failed"
  | "canceled";

// ─────────────────────────────────────────────────
//  Telemetry
// ─────────────────────────────────────────────────

/** Token counts for one model. Every field is optional; missing means "not reported". */
export interface TokenUsage {
  prompt?: number;
  completion?: number;
  total?: number;
  /** Prompt tokens served from the provider's cache (when reported). */
  cached?: number;
  /** Reasoning / thinking tokens (when reported). */
  reasoning?: number;
}

/**
 * Where a `cost_usd` figure came from. The SDK never estimates cost from a price list:
 * - `provider`: returned by the provider/SDK itself (Claude Agent SDK, OpenRouter, ...)
 * - `agent`:    reported by the agent's own code through `ctx.usage.record({ costUsd })`
 * When there is no cost, the marketplace prices `models[].tokens` from its own price table.
 */
export type CostSource = "provider" | "agent";

/** Usage of one model during a run (all calls to the same provider + model are merged). */
export interface ModelUsage {
  /** Model id as reported by the provider, e.g. "gpt-4o-2024-08-06" or "claude-sonnet-5-5". */
  id: string;
  provider?: string;
  /** Number of LLM calls (when known). */
  calls?: number;
  tokens: TokenUsage;
  /** Only present when EVERY call to this model reported a cost. */
  cost_usd?: number;
  cost_source?: CostSource;
  /** Summed LLM call latency in ms (when known). */
  latency_ms?: number;
}

export interface TelemetryData {
  /** Totals across all models. Kept for backward compatibility; see `models` for the breakdown. */
  llm_tokens?: TokenUsage;
  /** Comma-joined ids of `models`. Kept for backward compatibility. */
  model_used?: string;
  /** Per-model usage captured from adapters, OpenTelemetry spans, LangChain callbacks or `ctx.usage.record()`. */
  models?: ModelUsage[];
  /** Real cost when the provider reported it for every model. Never estimated by the SDK. */
  cost_usd?: number;
  cost_source?: CostSource;
  /** Base metrics auto-collected by the SDK */
  duration_ms?: number;
  input_bytes?: number;
  output_bytes?: number;
  chunks_streamed?: number;
  /** Framework-specific extras (OpenAI usage, LangGraph nodes, etc.) */
  framework?: Record<string, unknown>;
  /** Any custom metrics or telemetry added by the agent */
  [key: string]: unknown;
}

// ─────────────────────────────────────────────────
//  Capabilities & Manifest
// ─────────────────────────────────────────────────

export interface AgentCapabilities {
  streaming: boolean;
  delta_stream?: boolean;
  max_timeout_seconds?: number;
}

export interface AgentManifest {
  id: string;
  name: string;
  version: string;
  protocol_version: string;
  capabilities: AgentCapabilities;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
}

// ─────────────────────────────────────────────────
//  Health Check
// ─────────────────────────────────────────────────

export interface HealthCheckResponse {
  status: "ready" | "degraded" | "not_ready";
  protocol_version: string;
  uptime_seconds: number;
  environment_ready: boolean;
  capabilities?: AgentCapabilities;
  details?: Record<string, unknown>;
}

// ─────────────────────────────────────────────────
//  Execute Request / Response
// ─────────────────────────────────────────────────

export interface ExecuteRequest<TInput = Record<string, unknown>> {
  run_id?: string;
  input: TInput;
  deadline_ms?: number;
  metadata?: {
    buyer_id?: string;
    session_id?: string;
    [key: string]: unknown;
  };
}

export interface ExecuteSuccessResponse<TOutput = Record<string, unknown>> {
  run_id: string;
  status: "completed";
  duration_ms: number;
  output: TOutput;
  error?: false;
  telemetry?: TelemetryData;
}

export interface ExecuteFailureResponse {
  run_id: string;
  status: "failed" | "canceled";
  duration_ms: number;
  error: StructuredError;
  output?: false;
  telemetry?: TelemetryData;
}

export type ExecuteResponse<TOutput = Record<string, unknown>> =
  | ExecuteSuccessResponse<TOutput>
  | ExecuteFailureResponse;

// ─────────────────────────────────────────────────
//  SSE Protocol Events
// ─────────────────────────────────────────────────

export interface TaskStatusEvent {
  event: "task.status";
  run_id: string;
  status: TaskState;
  timestamp: number;
}

export interface TaskProgressEvent {
  event: "task.progress";
  run_id: string;
  percent: number;
  message?: string;
  step?: number;
  timestamp: number;
}

export interface TaskDeltaEvent {
  event: "task.delta";
  run_id: string;
  index: number;
  delta_type: "text" | "json_patch";
  content: string;
}

export interface TaskActivityEvent {
  event: "task.activity";
  run_id: string;
  activity_type: string;
  data?: Record<string, unknown>;
  timestamp: number;
}

export interface TaskCompletedEvent<TOutput = Record<string, unknown>> {
  event: "task.completed";
  run_id: string;
  duration_ms: number;
  output: TOutput;
  telemetry?: TelemetryData;
}

export interface TaskFailedEvent {
  event: "task.failed";
  run_id: string;
  duration_ms: number;
  error: StructuredError;
  /** Usage up to the failure, so cost of failed runs is still visible. */
  telemetry?: TelemetryData;
}

export interface HeartbeatEvent {
  event: "heartbeat";
  timestamp: number;
}

export type SSEProtocolEvent =
  | TaskStatusEvent
  | TaskProgressEvent
  | TaskDeltaEvent
  | TaskActivityEvent
  | TaskCompletedEvent
  | TaskFailedEvent
  | HeartbeatEvent;

// ─────────────────────────────────────────────────
//  Owner controls: POST /stop, /kill, /revive
// ─────────────────────────────────────────────────

/** Response of `POST /stop` ({ "run_id": "..." }). */
export interface StopResponse {
  run_id: string;
  /** `true` if the run was active and has been stopped. */
  stopped: boolean;
}

/** Response of `POST /kill` and `POST /revive`. */
export interface KillResponse {
  /** `true` while the kill switch is on (new runs are refused). */
  killed: boolean;
  /** Run IDs that were running and have been stopped. */
  stopped_runs: string[];
}

// ─────────────────────────────────────────────────
//  Stream Interface
// ─────────────────────────────────────────────────

export interface AgentStream {
  /**
   * Emit an incremental progress percentage (0 to 100) and an optional human-readable status message.
   * Sends a `task.progress` SSE event to the client. Does NOT complete the task.
   * 
   * @param percent Progress percentage from 0 to 100
   * @param message Optional short status description (e.g. "Scraping web sources...")
   * 
   * @example
   * stream.progress(25, "Searching Google...");
   */
  progress: (percent: number, message?: string) => void;

  /**
   * Stream a text or JSON patch delta/token chunk to the client.
   * Sends a `task.delta` SSE event. Does NOT complete the task.
   * 
   * @param content The text chunk or JSON patch delta to emit
   * @param type Delta type: `"text"` for normal LLM tokens, `"json_patch"` for structured objects (defaults to `"text"`)
   * 
   * @example
   * stream.delta("Hello ");
   * stream.delta("world!");
   */
  delta: (content: string, type?: "text" | "json_patch") => void;

  /**
   * Stream a chunk of text. Convenience alias for `stream.delta(chunk)` / `stream.write(chunk)`.
   * Allows developers familiar with standard streams to emit text chunks seamlessly.
   * 
   * @param chunk The text string to send
   * 
   * @example
   * stream.chunk("Here is the completed research response...");
   */
  chunk: (chunk: string) => void;

  /**
   * Write arbitrary text to the stream. Convenience alias for `stream.delta(text)`.
   * 
   * @param text The text string to send
   * 
   * @example
   * stream.write("Generating summary...");
   */
  write: (text: string) => void;

  /**
   * Emit a named activity event (e.g., tool calls, database lookups, background tasks, web search).
   * Sends a `task.activity` SSE event with arbitrary payload data.
   * 
   * @param type Type/identifier for this activity (e.g. `"web_search"`, `"tool_call"`, `"sql_query"`)
   * @param data Optional metadata payload describing the activity
   * 
   * @example
   * stream.activity("web_search", { query: "Quantum computing 2026", results: 5 });
   */
  activity: (type: string, data?: Record<string, unknown>) => void;

  /**
   * Emit a progress step message. Convenience alias for `stream.progress(0, label)`.
   * 
   * @param label Short description of the step currently being executed
   * 
   * @example
   * stream.step("Initializing OpenAI client...");
   */
  step: (label: string) => void;

  /**
   * Emit a custom raw SSE event with arbitrary name and JSON-serializable data.
   * 
   * @param event The SSE event name (e.g. `"custom_metric"`)
   * @param data Payload data object
   * 
   * @example
   * stream.emit("custom_event", { timestamp: Date.now(), alert: "high_load" });
   */
  emit: (event: string, data: unknown) => void;

  /**
   * Check whether the SSE connection was aborted or closed by the client.
   * Use this to break early out of long-running loops or background jobs.
   * 
   * @returns `true` if client disconnected, `false` otherwise
   * 
   * @example
   * if (stream.isClosed()) {
   *   console.log("Client cancelled request, terminating workflow...");
   *   return;
   * }
   */
  isClosed: () => boolean;
}

// ─────────────────────────────────────────────────
//  Logger & Metric helpers
// ─────────────────────────────────────────────────

export interface AgentLogger {
  info: (message: string, data?: Record<string, unknown>) => void;
  warn: (message: string, data?: Record<string, unknown>) => void;
  error: (message: string, data?: Record<string, unknown>) => void;
  debug: (message: string, data?: Record<string, unknown>) => void;
}

export interface AgentMetric {
  count: (name: string, value?: number) => void;
  gauge: (name: string, value: number) => void;
  timing: (name: string, durationMs: number) => void;
}

// ─────────────────────────────────────────────────
//  Usage recording (models, tokens, cost)
// ─────────────────────────────────────────────────

export interface UsageRecord {
  /** Model id, e.g. "gpt-4o", "claude-sonnet-5-5", "llama-3.3-70b-versatile". */
  model: string;
  provider?: string;
  tokens?: TokenUsage;
  /** Real cost of this call in USD, only if you actually know it (e.g. OpenRouter `usage.cost`). */
  costUsd?: number;
  latencyMs?: number;
  /** Number of calls this record covers (default 1). */
  calls?: number;
}

export interface AgentUsage {
  /**
   * Report an LLM call made by custom code. Never throws; bad values are ignored.
   *
   * @example
   * ctx.usage.record({ model: res.model, provider: "groq", tokens: { prompt: u.prompt_tokens, completion: u.completion_tokens } });
   */
  record: (usage: UsageRecord) => void;
}

// ─────────────────────────────────────────────────
//  Execution Context
// ─────────────────────────────────────────────────

/**
 * Execution context supplied to the agent's `execute({ input, stream, ... })` handler.
 * Provides all operational handles for streaming, logging, metrics, and abort signals.
 */
export interface AgentExecutionContext<TInput = Record<string, unknown>> {
  /**
   * Unique execution ID generated for this task run.
   * Useful for correlation with external logs, database records, and Temporal workflows.
   */
  runId: string;

  /**
   * Validated input payload parsed against `inputSchema` (if provided), or raw parsed JSON body.
   */
  input: TInput;

  /**
   * Real-time SSE streaming interface. Use this to stream deltas, progress, activities, and custom events.
   * 
   * @example
   * stream.progress(50, "Synthesizing answer...");
   * stream.delta("Thinking complete. Result is: ...");
   */
  stream: AgentStream;

  /**
   * Standard `AbortSignal` triggered if the client disconnects or if the request times out.
   * Listen to this or pass it to `fetch` / OpenAI SDK calls to cancel operations immediately.
   * 
   * @example
   * signal.addEventListener("abort", () => {
   *   console.log("Task aborted");
   * });
   */
  signal: AbortSignal;

  /**
   * Structured contextual logger. Logs are tagged with `runId` and sent to stderr/stdout or marketplace telemetry.
   * 
   * @example
   * log.info("Research initiated", { topic: input.prompt });
   * log.error("Failed to fetch page", { url });
   */
  log: AgentLogger;

  /**
   * Telemetry metrics collector for counters, gauges, and latency timings.
   * Automatically batched and reported with task completion.
   * 
   * @example
   * metric.count("cache_hits", 1);
   * metric.timing("llm_duration", 1450);
   */
  metric: AgentMetric;

  /**
   * Report which models were used and how many tokens they consumed. Needed only for custom
   * LLM code; the Catelog adapters, OpenTelemetry spans (`catelogSpanProcessor`) and the
   * LangChain handler (`createLangChainUsageHandler`) report automatically.
   */
  usage: AgentUsage;

  /**
   * Optional metadata passed by the marketplace caller (e.g., caller user ID, organization, request trace IDs).
   */
  metadata?: Record<string, unknown>;

  /**
   * Absolute deadline in epoch milliseconds when this execution will time out.
   */
  deadlineMs?: number;
}

export interface AgentExecutionResult<TOutput = Record<string, unknown>> {
  output: TOutput;
  telemetry?: TelemetryData;
}
