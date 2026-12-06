import { SecurityManager, SecurityVerificationError } from "./security.js";
import { SSEWriter, NoopStream } from "./sse.js";
import { toJsonSchema, validateSchemaData, type SchemaLike } from "./schema.js";
import { buildExecutionContext } from "./context.js";
import { TelemetryReporter } from "./telemetry.js";
import { runWithTracker } from "./usage.js";
import { BodyTooLargeError, LimitGuard, type LimitsConfig } from "./limits.js";
import {
  pipeAiSdkStream,
  pipeOpenAiStream,
  pipeLangGraphStream,
  pipeAsyncIterableStream,
} from "./adapters.js";
import {
  PROTOCOL_VERSION,
  type AgentCapabilities,
  type AgentExecutionContext,
  type AgentExecutionResult,
  type AgentManifest,
  type ExecuteRequest,
  type ExecuteResponse,
  type HealthCheckResponse,
  type StructuredError,
  type StopResponse,
  type KillResponse,
  type TelemetryData,
} from "./types.js";
import { startAgentServer, type ServerOptions } from "./server.js";
import type { IncomingMessage, ServerResponse, Server } from "node:http";

// ─────────────────────────────────────────────────
//  CatelogAgent Config
// ─────────────────────────────────────────────────

export interface CatelogAgentConfig<TInput = any, TOutput = any> {
  /** Unique slug ID (auto-generated from name if omitted) */
  id?: string;
  /** Human-readable agent name */
  name: string;
  /** Semantic version (default: "1.0.0") */
  version?: string;
  /**
   * Secret key for HMAC / Bearer auth.
   * Auto-reads CATELOG_SECRET_KEY from env if omitted.
   */
  secretKey?: string;
  /**
   * Publishable key for public endpoints.
   * Auto-reads CATELOG_PUBLIC_KEY from env if omitted.
   */
  publicKey?: string;
  /**
   * REQUIRED. Hard limit, in minutes, for a single run.
   * When it elapses the run fails with `EXECUTION_TIMEOUT` (retryable) and `signal` is aborted,
   * even if your code ignores the signal. A caller's `deadline_ms` can only shorten it.
   * Fractions are allowed (e.g. `0.5` = 30 seconds).
   */
  maxTimeoutMinute: number;
  /** Partial capabilities overrides */
  capabilities?: Partial<AgentCapabilities>;
  /**
   * Input schema (Zod or JSON Schema). OPTIONAL — if omitted, accepts any JSON.
   */
  inputSchema?: SchemaLike;
  /**
   * Output schema (Zod or JSON Schema). OPTIONAL — if omitted, no output validation.
   */
  outputSchema?: SchemaLike;
  /**
   * The core execution function. This is the ONLY thing the developer MUST provide.
   *
   * - Return a value → task completes automatically
   * - Throw an error → task fails automatically
   * - Watch ctx.signal → it aborts on timeout, stop() and kill()
   * - Use stream.delta() / stream.progress() → real-time events to marketplace
   */
  execute: (ctx: AgentExecutionContext<TInput>) => Promise<AgentExecutionResult<TOutput> | TOutput>;
  /** Optional telemetry reporting config */
  telemetry?: {
    endpoint?: string;
    disabled?: boolean;
  };
  /** Optional protection limits (all off by default). */
  limits?: LimitsConfig;
}

// ─────────────────────────────────────────────────
//  CatelogAgent Class
// ─────────────────────────────────────────────────

export class CatelogAgent<TInput = any, TOutput = any> {
  public readonly id: string;
  public readonly name: string;
  public readonly version: string;
  public readonly capabilities: AgentCapabilities;
  public readonly security: SecurityManager;
  private readonly config: CatelogAgentConfig<TInput, TOutput>;
  private readonly maxTimeoutMs: number;
  private readonly startTime: number;
  private readonly telemetryReporter: TelemetryReporter;
  private readonly limits: LimitGuard;
  /** Abort handles for every in-flight run, used by stop(), kill() and draining. */
  private readonly activeRuns = new Map<string, AbortController>();
  /** Why a run was stopped on purpose (so it reports TASK_CANCELED with that reason). */
  private readonly stopReasons = new Map<string, string>();
  private killed: { reason: string; at: number } | null = null;
  private draining = false;
  private idleWaiters: Array<() => void> = [];

  constructor(config: CatelogAgentConfig<TInput, TOutput>) {
    const maxTimeoutMinute = config.maxTimeoutMinute as unknown;
    if (typeof maxTimeoutMinute !== "number" || !Number.isFinite(maxTimeoutMinute) || maxTimeoutMinute <= 0) {
      throw new Error(
        `[catelog] maxTimeoutMinute missing or invalid in createAgent({ name: "${config.name}" }). ` +
          `Set a positive number of minutes, e.g. maxTimeoutMinute: 5. ` +
          `This hard limit stops runs that hang and is required for every agent.`,
      );
    }
    this.config = config;
    this.maxTimeoutMs = Math.round(maxTimeoutMinute * 60_000);
    this.name = config.name;
    this.id = config.id || slugify(config.name);
    this.version = config.version || "1.0.0";
    this.capabilities = {
      streaming: true,
      delta_stream: true,
      ...config.capabilities,
      // Derived from maxTimeoutMinute so the advertised limit is always the enforced one
      max_timeout_seconds: Math.ceil(this.maxTimeoutMs / 1000),
    };
    this.security = new SecurityManager({
      secret: config.secretKey,
      publicKey: config.publicKey,
    });
    this.startTime = Date.now();
    this.telemetryReporter = new TelemetryReporter(config.telemetry);
    this.limits = new LimitGuard(config.limits);
  }

  // ─────────────────────────────────────────────
  //  GET /health — Ping probe for registration
  // ─────────────────────────────────────────────

  /**
   * Generates the health check payload for `GET /health`.
   * Used by the marketplace engine to verify agent liveness, check protocol compatibility,
   * and introspect supported capabilities before routing calls.
   */
  public getHealth(): HealthCheckResponse {
    return {
      status: "ready",
      protocol_version: PROTOCOL_VERSION,
      uptime_seconds: Math.floor((Date.now() - this.startTime) / 1000),
      environment_ready: true,
      capabilities: this.capabilities,
    };
  }

  // ─────────────────────────────────────────────
  //  GET /schema — Agent Manifest
  // ─────────────────────────────────────────────

  /**
   * Generates the agent manifest payload for `GET /schema`.
   * Converts Zod or JSON Schema schemas into the standard MAPS agent manifest
   * containing identification, capabilities, and input/output contracts.
   */
  public getManifest(): AgentManifest {
    return {
      id: this.id,
      name: this.name,
      version: this.version,
      protocol_version: PROTOCOL_VERSION,
      capabilities: this.capabilities,
      input_schema: this.config.inputSchema
        ? toJsonSchema(this.config.inputSchema, "InputSchema")
        : { type: "object", additionalProperties: true },
      output_schema: this.config.outputSchema
        ? toJsonSchema(this.config.outputSchema, "OutputSchema")
        : { type: "object", additionalProperties: true },
    };
  }

  // ─────────────────────────────────────────────
  //  .listen(port) — Start the agent server
  // ─────────────────────────────────────────────

  /**
   * Starts a standalone Node HTTP server running the Catelog MAPS protocol endpoints:
   * - `GET  /health` - Liveness probe & capabilities
   * - `GET  /schema` - Manifest & input/output schemas
   * - `POST /execute` - Run the agent (SSE stream, or plain JSON if the caller does not ask for SSE)
   * - `POST /stop`    - Stop one running task (owner only)
   * - `POST /kill`    - Kill switch on: stop everything, refuse new runs (owner only)
   * - `POST /revive`  - Kill switch off (owner only)
   *
   * @param portOrOptions Port number (e.g., 3000) or server options object
   * @returns Running Node.js `http.Server` instance
   *
   * @example
   * ```ts
   * agent.listen(3000);
   * ```
   */
  public listen(portOrOptions?: number | ServerOptions): Server {
    const opts = typeof portOrOptions === "number" ? { port: portOrOptions } : portOrOptions;
    return startAgentServer(this, opts);
  }

  /**
   * Alias for `.listen(port)`. Starts the agent HTTP server.
   *
   * @param portOrOptions Port number or server options
   */
  public serve(portOrOptions?: number | ServerOptions): Server {
    return this.listen(portOrOptions);
  }

  // ─────────────────────────────────────────────
  //  Request Router
  // ─────────────────────────────────────────────

  /**
   * Custom request router for mounting Catelog inside an existing server
   * (e.g. Express, Fastify, Next.js API routes, or native `http.createServer`).
   *
   * @param req Incoming Node.js HTTP request
   * @param res Outgoing Node.js HTTP response
   *
   * @example
   * ```ts
   * const server = http.createServer((req, res) => {
   *   if (req.url.startsWith("/marketplace")) {
   *     agent.handleRequest(req, res);
   *   }
   * });
   * ```
   */
  public async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method?.toUpperCase() || "GET";
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;

    // CORS
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Accept, Authorization, " +
      "X-Marketplace-Protocol, X-Marketplace-Timestamp, X-Marketplace-Nonce, " +
      "X-Marketplace-Run-Id, X-Marketplace-Signature"
    );

    if (method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      // Health probe
      if (pathname === "/health" && method === "GET") {
        this.writeJson(res, 200, this.getHealth());
        return;
      }

      // Schema manifest
      if (pathname === "/schema" && method === "GET") {
        this.writeJson(res, 200, this.getManifest());
        return;
      }

      // Execute
      if (pathname === "/execute" && method === "POST") {
        await this.handleExecute(req, res);
        return;
      }

      // Owner controls: stop one run, kill switch on/off
      if (method === "POST" && (pathname === "/stop" || pathname === "/kill" || pathname === "/revive")) {
        await this.handleControl(req, res, pathname.slice(1) as "stop" | "kill" | "revive");
        return;
      }

      this.writeJson(res, 404, {
        error: { code: "NOT_FOUND", message: `${method} ${pathname} not found`, retryable: false },
      });
    } catch (err) {
      const error = normalizeError(err);
      this.writeJson(res, 500, { error });
    }
  }

  // ─────────────────────────────────────────────
  //  POST /execute — Core Execution Handler
  // ─────────────────────────────────────────────

  private async handleExecute(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (this.killed) {
      this.writeJson(res, 503, {
        error: { code: "AGENT_KILLED", message: this.killed.reason, retryable: false },
      });
      return;
    }

    if (this.draining) {
      res.setHeader("Retry-After", "5");
      this.writeJson(res, 503, {
        error: { code: "SHUTTING_DOWN", message: "Agent is shutting down", retryable: true },
      });
      return;
    }

    const rejection = this.limits.admit(req);
    if (rejection) {
      if (rejection.retryAfterSec) res.setHeader("Retry-After", String(rejection.retryAfterSec));
      this.writeJson(res, rejection.status, {
        error: { code: rejection.code, message: rejection.message, retryable: true },
      });
      return;
    }

    try {
      await this.runExecute(req, res);
    } finally {
      this.limits.release();
      this.notifyIfIdle();
    }
  }

  private async runExecute(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let rawBody: Buffer;
    try {
      rawBody = await readBody(req, this.limits.maxBodyBytes);
    } catch (err) {
      if (err instanceof BodyTooLargeError) {
        res.setHeader("Connection", "close");
        this.writeJson(res, 413, {
          error: { code: "PAYLOAD_TOO_LARGE", message: err.message, retryable: false },
        });
        return;
      }
      throw err;
    }
    const headers = req.headers as Record<string, string | string[] | undefined>;
    const path = req.url || "/execute";
    const method = req.method || "POST";

    // ── Authentication (Dual-Mode: Bearer / HMAC / Dev) ──
    let authInfo: { runId: string; nonce: string; timestamp: number; authMode: string };
    try {
      authInfo = this.security.authenticateRequest({ method, path, headers, rawBody });
    } catch (err) {
      if (err instanceof SecurityVerificationError) {
        this.writeJson(res, err.statusCode, {
          error: { code: err.code, message: err.message, retryable: false },
        });
        return;
      }
      throw err;
    }

    // ── Parse body ──
    let payload: ExecuteRequest<TInput>;
    try {
      payload = rawBody.length > 0 ? JSON.parse(rawBody.toString("utf8")) : { input: {} };
    } catch {
      this.writeJson(res, 400, {
        error: { code: "INVALID_INPUT", message: "Malformed JSON body", retryable: false },
      });
      return;
    }

    const runId = payload.run_id || authInfo.runId;
    const inputBytes = rawBody.length;

    // ── Optional input validation (only if schema provided) ──
    let validatedInput: TInput;
    if (this.config.inputSchema) {
      const validation = validateSchemaData<TInput>(this.config.inputSchema, payload.input);
      if (!validation.success) {
        this.writeJson(res, 400, {
          run_id: runId,
          status: "failed",
          duration_ms: 0,
          error: {
            code: "INVALID_INPUT",
            message: `Validation failed: ${validation.errors.join("; ")}`,
            retryable: false,
            details: { validationErrors: validation.errors },
          },
        });
        return;
      }
      validatedInput = validation.data;
    } else {
      // No schema — accept any input
      validatedInput = (payload.input ?? {}) as TInput;
    }

    this.security.markRunStarted(runId);

    const startTs = Date.now();
    const acceptsSse = req.headers.accept?.includes("text/event-stream") ?? true;
    const abortController = new AbortController();
    this.activeRuns.set(runId, abortController);
    try {
      if (acceptsSse) {
        await this.executeWithSSE(runId, validatedInput, payload, inputBytes, startTs, res, abortController);
      } else {
        await this.executeWithJSON(runId, validatedInput, payload, inputBytes, startTs, res, abortController);
      }
    } finally {
      this.activeRuns.delete(runId);
      this.stopReasons.delete(runId);
    }
  }

  // ── Deadline + stop enforcement ──

  /**
   * Runs the agent's `execute` and ends it as soon as any of these happens:
   * - `min(maxTimeoutMinute, caller deadline_ms)` elapses → `ExecutionTimeoutError`
   * - `stop(runId)` / `kill()` is called → `RunStoppedError`
   * - the client disconnects or the server shuts down
   *
   * The race guarantees the run ends on time even if the agent ignores `ctx.signal`.
   * The signal is still aborted so well-behaved agents stop their work; code that
   * ignores it keeps running in the background until it finishes on its own.
   */
  private async executeWithDeadline(
    ctx: AgentExecutionContext<TInput>,
    abortController: AbortController,
    callerDeadlineMs?: number,
  ): Promise<Awaited<ReturnType<CatelogAgentConfig<TInput, TOutput>["execute"]>>> {
    let limitMs = this.maxTimeoutMs;
    if (callerDeadlineMs && callerDeadlineMs > Date.now()) {
      limitMs = Math.min(limitMs, callerDeadlineMs - Date.now());
    }

    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const err = new ExecutionTimeoutError(limitMs);
        abortController.abort(err);
        reject(err);
      }, limitMs);
    });

    const signal = abortController.signal;
    let onAbort: (() => void) | undefined;
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(signal.reason ?? new Error("CLIENT_DISCONNECTED"));
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    });
    aborted.catch(() => {});

    // If another branch wins, the agent's own promise may reject later; don't let that go unhandled.
    const running = Promise.resolve().then(() => runWithTracker(ctx, () => this.config.execute(ctx)));
    running.catch(() => {});

    try {
      return await Promise.race([running, timeout, aborted]);
    } finally {
      if (timer) clearTimeout(timer);
      if (onAbort) signal.removeEventListener("abort", onAbort);
    }
  }

  /** True when the run ended because someone called stop()/kill() (or the client left), not a timeout. */
  private wasCanceled(abortController: AbortController, err: unknown): boolean {
    return abortController.signal.aborted && !(err instanceof ExecutionTimeoutError);
  }

  private cancelMessage(runId: string, err: unknown): string {
    if (err instanceof RunStoppedError) return err.message;
    return this.stopReasons.get(runId) ?? "Execution was canceled";
  }

  // ── SSE Streaming Execution ──

  private async executeWithSSE(
    runId: string, input: TInput, payload: ExecuteRequest<TInput>,
    inputBytes: number, startTs: number,
    res: ServerResponse, abortController: AbortController,
  ): Promise<void> {
    const sseWriter = new SSEWriter(runId, res, {
      onClientDisconnect: () => abortController.abort(new Error("CLIENT_DISCONNECTED")),
    });

    // Emit initial working status
    sseWriter.sendTaskStatus("working");

    const { ctx, telemetryCollector } = buildExecutionContext({
      runId,
      input,
      stream: sseWriter,
      signal: abortController.signal,
      metadata: payload.metadata,
      deadlineMs: payload.deadline_ms,
      inputBytes,
    });

    try {
      const rawResult = await this.executeWithDeadline(ctx, abortController, payload.deadline_ms);
      const durationMs = Date.now() - startTs;

      const result = this.normalizeExecuteResult<TOutput>(rawResult);
      const outputBytes = JSON.stringify(result.output ?? null).length;
      const telemetry = telemetryCollector.finalize({
        ...result.telemetry,
        duration_ms: durationMs,
        output_bytes: outputBytes,
        chunks_streamed: sseWriter.chunksStreamed,
      });

      sseWriter.sendTaskCompleted(result.output, durationMs, telemetry);
      this.reportTelemetry(runId, "completed", telemetry, durationMs);
    } catch (err) {
      const durationMs = Date.now() - startTs;

      // Failed runs still spent tokens, so they carry whatever usage was captured
      const failedTelemetry = telemetryCollector.finalize({ duration_ms: durationMs });
      if (this.wasCanceled(abortController, err)) {
        sseWriter.sendTaskCanceled(durationMs, failedTelemetry, this.cancelMessage(runId, err));
        this.reportTelemetry(runId, "canceled", failedTelemetry, durationMs);
      } else {
        const error = normalizeError(err);
        sseWriter.sendTaskFailed(error, durationMs, failedTelemetry);
        this.reportTelemetry(runId, "failed", failedTelemetry, durationMs);
      }
    } finally {
      this.security.markRunCompleted(runId);
    }
  }

  // ── Plain JSON Execution (client did not ask for text/event-stream) ──

  private async executeWithJSON(
    runId: string, input: TInput, payload: ExecuteRequest<TInput>,
    inputBytes: number, startTs: number,
    res: ServerResponse, abortController: AbortController,
  ): Promise<void> {
    const noopStream = new NoopStream();

    const { ctx, telemetryCollector } = buildExecutionContext({
      runId,
      input,
      stream: noopStream,
      signal: abortController.signal,
      metadata: payload.metadata,
      deadlineMs: payload.deadline_ms,
      inputBytes,
    });

    try {
      const rawResult = await this.executeWithDeadline(ctx, abortController, payload.deadline_ms);
      const durationMs = Date.now() - startTs;

      const result = this.normalizeExecuteResult<TOutput>(rawResult);
      const outputBytes = JSON.stringify(result.output ?? null).length;
      const telemetry = telemetryCollector.finalize({
        ...result.telemetry,
        duration_ms: durationMs,
        output_bytes: outputBytes,
        chunks_streamed: noopStream.chunksStreamed,
      });

      this.security.markRunCompleted(runId);
      res.setHeader("X-Catelog-Duration-Ms", String(durationMs));
      const response: ExecuteResponse<TOutput> = {
        run_id: runId,
        status: "completed",
        duration_ms: durationMs,
        output: result.output,
        telemetry,
      };
      this.writeJson(res, 200, response);
      this.reportTelemetry(runId, "completed", telemetry, durationMs);
    } catch (err) {
      const durationMs = Date.now() - startTs;
      this.security.markRunCompleted(runId);

      const canceled = this.wasCanceled(abortController, err);
      const error = canceled
        ? { code: "TASK_CANCELED", message: this.cancelMessage(runId, err), retryable: false }
        : normalizeError(err);
      const failedTelemetry = telemetryCollector.finalize({ duration_ms: durationMs });
      const response: ExecuteResponse<TOutput> = {
        run_id: runId,
        status: canceled ? "canceled" : "failed",
        duration_ms: durationMs,
        error,
        telemetry: failedTelemetry,
      };
      this.writeJson(res, 200, response);
      this.reportTelemetry(runId, canceled ? "canceled" : "failed", failedTelemetry, durationMs);
    }
  }

  // ─────────────────────────────────────────────
  //  Stop + Kill switch
  // ─────────────────────────────────────────────

  /** IDs of the runs currently executing in this process. */
  public get activeRunIds(): string[] {
    return [...this.activeRuns.keys()];
  }

  /** True while the kill switch is on: every `/execute` is refused with 503 `AGENT_KILLED`. */
  public get isKilled(): boolean {
    return this.killed !== null;
  }

  /**
   * Stops ONE running task. Its `ctx.signal` aborts, the buyer receives `task.failed`
   * with code `TASK_CANCELED`, and the run ends even if your code ignores the signal.
   *
   * @returns `true` if the run was active and has been stopped, `false` if it is unknown or already finished.
   */
  public stop(runId: string, reason = "Stopped by the agent owner"): boolean {
    const controller = this.activeRuns.get(runId);
    if (!controller || controller.signal.aborted) return false;
    this.stopReasons.set(runId, reason);
    controller.abort(new RunStoppedError(reason));
    return true;
  }

  /** Stops every running task but keeps accepting new ones. @returns the run IDs that were stopped. */
  public stopAll(reason = "Stopped by the agent owner"): string[] {
    const stopped: string[] = [];
    for (const runId of [...this.activeRuns.keys()]) {
      if (this.stop(runId, reason)) stopped.push(runId);
    }
    return stopped;
  }

  /**
   * KILL SWITCH. Immediately stops every running task AND refuses all new `/execute`
   * calls with 503 `AGENT_KILLED` until `revive()` is called. `/health` and `/schema` stay up.
   *
   * Use it when an agent misbehaves, burns money, or a key is compromised.
   * @returns the run IDs that were stopped.
   */
  public kill(reason = "Agent disabled by its owner"): string[] {
    this.killed = { reason, at: Date.now() };
    return this.stopAll(reason);
  }

  /** Turns the kill switch off so the agent accepts new runs again. */
  public revive(): void {
    this.killed = null;
  }

  private async handleControl(req: IncomingMessage, res: ServerResponse, action: "stop" | "kill" | "revive"): Promise<void> {
    let rawBody: Buffer;
    try {
      rawBody = await readBody(req, 16 * 1024);
    } catch (err) {
      if (err instanceof BodyTooLargeError) {
        this.writeJson(res, 413, { error: { code: "PAYLOAD_TOO_LARGE", message: err.message, retryable: false } });
        return;
      }
      throw err;
    }

    // Owner-only: HMAC from the Catelog gateway, the secret key, or dev mode. Public keys and test tokens cannot.
    try {
      const auth = this.security.authenticateRequest({
        method: req.method || "POST",
        path: req.url || `/${action}`,
        headers: req.headers as Record<string, string | string[] | undefined>,
        rawBody,
      });
      if (auth.authMode !== "hmac" && auth.authMode !== "bearer" && auth.authMode !== "dev") {
        this.writeJson(res, 403, {
          error: { code: "AUTH_FORBIDDEN", message: `${action} requires the secret key or a signed gateway request`, retryable: false },
        });
        return;
      }
    } catch (err) {
      if (err instanceof SecurityVerificationError) {
        this.writeJson(res, err.statusCode, { error: { code: err.code, message: err.message, retryable: false } });
        return;
      }
      throw err;
    }

    let body: { run_id?: unknown; reason?: unknown } = {};
    try {
      if (rawBody.length > 0) body = JSON.parse(rawBody.toString("utf8"));
    } catch {
      this.writeJson(res, 400, { error: { code: "INVALID_INPUT", message: "Malformed JSON body", retryable: false } });
      return;
    }
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 300) : undefined;

    if (action === "stop") {
      const runId = typeof body.run_id === "string" ? body.run_id : "";
      if (!runId) {
        this.writeJson(res, 400, { error: { code: "INVALID_INPUT", message: "run_id is required", retryable: false } });
        return;
      }
      const stopped = this.stop(runId, reason);
      const response: StopResponse = { run_id: runId, stopped };
      this.writeJson(res, stopped ? 200 : 404, stopped ? response : {
        ...response,
        error: { code: "NOT_FOUND", message: `No active run: ${runId}`, retryable: false },
      });
      return;
    }

    if (action === "kill") {
      const stopped = this.kill(reason);
      const response: KillResponse = { killed: true, stopped_runs: stopped };
      this.writeJson(res, 200, response);
      return;
    }

    this.revive();
    const response: KillResponse = { killed: false, stopped_runs: [] };
    this.writeJson(res, 200, response);
  }

  // ── Graceful Shutdown ──

  /** True once `shutdown()` has started; new `/execute` calls are refused with 503. */
  public get isShuttingDown(): boolean {
    return this.draining;
  }

  /**
   * Stops accepting new runs, waits for in-flight runs to finish, then aborts any
   * stragglers after `timeoutMs`. Safe to call more than once.
   *
   * @param timeoutMs How long to let running tasks finish (default: 25s)
   */
  public async shutdown(timeoutMs = 25_000): Promise<void> {
    this.draining = true;

    if (this.activeRuns.size > 0) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, timeoutMs);
        timer.unref();
        this.idleWaiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    // Anything still running ran out of time: tell the work to stop.
    for (const controller of this.activeRuns.values()) {
      controller.abort(new Error("SERVER_SHUTDOWN"));
    }
  }

  private notifyIfIdle(): void {
    if (this.draining && this.activeRuns.size === 0 && this.idleWaiters.length > 0) {
      const waiters = this.idleWaiters;
      this.idleWaiters = [];
      for (const wake of waiters) wake();
    }
  }

  // ── Helpers ──

  /**
   * Normalize the developer's return value into our standard result shape.
   * Supports:
   * - { output: T, telemetry?: ... } → standard result
   * - Any other value → treated as the output directly
   */
  private normalizeExecuteResult<T>(raw: any): AgentExecutionResult<T> {
    if (raw && typeof raw === "object" && "output" in raw) {
      return raw as AgentExecutionResult<T>;
    }
    // The developer just returned a plain object — that IS the output
    return { output: raw as T };
  }

  private reportTelemetry(runId: string, status: string, telemetry: TelemetryData, durationMs: number): void {
    this.telemetryReporter.report({
      agentId: this.id,
      runId,
      status,
      telemetry: { ...telemetry, duration_ms: durationMs },
      timestamp: Date.now(),
    });
  }

  private writeJson(res: ServerResponse, status: number, data: unknown): void {
    if (res.writableEnded) return;
    const body = JSON.stringify(data);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(body),
    });
    res.end(body);
  }
}

// ─────────────────────────────────────────────────
//  Factory Function
// ─────────────────────────────────────────────────

/**
 * Creates and configures a new `CatelogAgent` instance conforming to the
 * Marketplace Agent Protocol Specification (MAPS).
 *
 * Developers define the agent metadata, schemas, and a single `execute` function.
 * The SDK automatically provides:
 * - Built-in HTTP router (`/health`, `/schema`, `/execute`, `/stop`, `/kill`, `/revive`)
 * - Dual-mode security (Bearer API key + HMAC-SHA256 signatures)
 * - Real-time SSE streaming (`task.progress`, `task.delta`, `task.activity`)
 * - Schema validation via Zod or JSON Schema
 * - Execution telemetry and duration metrics
 *
 * @param config Configuration options including `name`, `execute`, schemas, and security keys
 * @returns Configured `CatelogAgent` instance ready for `.listen()` or `.handleRequest()`
 *
 * @example
 * ```ts
 * import { createAgent } from "catelog";
 * import { z } from "zod";
 *
 * const agent = createAgent({
 *   name: "Summarizer Agent",
 *   inputSchema: z.object({ text: z.string().min(1) }),
 *   outputSchema: z.object({ summary: z.string() }),
 *   async execute({ input, stream, log }) {
 *     stream.step("Analyzing input...");
 *     stream.progress(50, "Generating summary...");
 *     return {
 *       output: { summary: "..." }
 *     };
 *   }
 * });
 *
 * agent.listen(4000);
 * ```
 */
export function createAgent<TInput = any, TOutput = any>(
  config: CatelogAgentConfig<TInput, TOutput>
): CatelogAgent<TInput, TOutput> {
  return new CatelogAgent(config);
}

/**
 * Legacy alias for `createAgent`.
 * Creates and configures a new `CatelogAgent` instance for the Marketplace.
 *
 * @param config Configuration options for the agent
 */
export function createMarketplaceAgent<TInput = any, TOutput = any>(
  config: CatelogAgentConfig<TInput, TOutput>
): CatelogAgent<TInput, TOutput> {
  return new CatelogAgent(config);
}

// Backward compat alias
export { CatelogAgent as MarketplaceAgent };
export type { CatelogAgentConfig as MarketplaceAgentConfig };

// ─────────────────────────────────────────────────
//  Utilities
// ─────────────────────────────────────────────────

/** Thrown when a run exceeds `maxTimeoutMinute` (or the caller's shorter `deadline_ms`). */
class ExecutionTimeoutError extends Error {
  readonly code = "EXECUTION_TIMEOUT";
  readonly retryable = true;

  constructor(limitMs: number) {
    super(`Run exceeded its time limit of ${Math.round(limitMs / 100) / 10}s`);
    this.name = "ExecutionTimeoutError";
  }
}

/** Thrown into a run when `stop()` / `kill()` ends it on purpose. */
class RunStoppedError extends Error {
  readonly code = "TASK_CANCELED";
  readonly retryable = false;

  constructor(reason: string) {
    super(reason);
    this.name = "RunStoppedError";
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeError(err: unknown, defaultCode = "INTERNAL_CRASH"): StructuredError {
  if (err instanceof Error) {
    if (err.name === "AbortError" || err.message === "EXECUTION_TIMEOUT") {
      return { code: "EXECUTION_TIMEOUT", message: "Exceeded deadline or timeout", retryable: true };
    }
    if (err.message === "SERVER_SHUTDOWN") {
      return { code: "TASK_INTERRUPTED", message: "Agent is shutting down", retryable: true };
    }
    if (err instanceof RunStoppedError) {
      return { code: "TASK_CANCELED", message: err.message, retryable: false };
    }
    if (err.message === "CLIENT_DISCONNECTED") {
      return { code: "TASK_CANCELED", message: "Client disconnected", retryable: false };
    }

    const code = (err as any).code || defaultCode;
    const retryable = (err as any).retryable ?? false;
    return { code, message: err.message, retryable };
  }

  return { code: defaultCode, message: String(err), retryable: false };
}

async function readBody(req: IncomingMessage, maxBytes?: number): Promise<Buffer> {
  const declared = Number.parseInt(req.headers["content-length"] ?? "", 10);
  if (maxBytes !== undefined && declared > maxBytes) {
    req.resume();
    throw new BodyTooLargeError(maxBytes);
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buf.length;
      if (maxBytes !== undefined && size > maxBytes) {
        chunks.length = 0;
        req.removeAllListeners("data");
        req.resume();
        reject(new BodyTooLargeError(maxBytes));
        return;
      }
      chunks.push(buf);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
