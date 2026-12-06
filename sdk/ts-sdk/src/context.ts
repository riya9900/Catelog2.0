import type {
  AgentExecutionContext,
  AgentStream,
} from "./types.js";
import { createLogger, createTelemetryCollector, type TelemetryCollector } from "./telemetry.js";
import { UsageTracker, bindTracker } from "./usage.js";

// ─────────────────────────────────────────────────
//  Build Execution Context
// ─────────────────────────────────────────────────

export interface BuildContextOptions<TInput> {
  runId: string;
  input: TInput;
  stream: AgentStream;
  signal: AbortSignal;
  metadata?: Record<string, unknown>;
  deadlineMs?: number;
  inputBytes: number;
}

export interface BuiltContext<TInput> {
  ctx: AgentExecutionContext<TInput>;
  telemetryCollector: TelemetryCollector;
}

export function buildExecutionContext<TInput>(
  options: BuildContextOptions<TInput>
): BuiltContext<TInput> {
  const {
    runId,
    input,
    stream,
    signal,
    metadata,
    deadlineMs,
    inputBytes,
  } = options;

  // Logger
  const log = createLogger(runId);

  // Telemetry collector
  const tracker = new UsageTracker();
  const telemetryCollector = createTelemetryCollector({ inputBytes, tracker });
  const metric = telemetryCollector.getMetricHelper();

  const ctx: AgentExecutionContext<TInput> = {
    runId,
    input,
    stream,
    signal,
    log,
    metric,
    usage: tracker.facade(),
    metadata,
    deadlineMs,
  };

  bindTracker(ctx, tracker);
  return { ctx, telemetryCollector };
}
