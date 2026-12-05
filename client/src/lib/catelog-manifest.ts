/**
 * catelog.toml (schema v1) for open-source / self-hosted agents.
 *
 * Deliberately lenient: only `agent.name` and `agent.runtime` are required, unknown keys are
 * ignored, and everything else is optional. But a field that IS present must be the right type and value, so a
 * mistyped manifest never counts as valid.
 */

export const RUNTIMES = ["cli", "docker", "desktop", "mcp", "server", "daemon", "other"] as const;
export type Runtime = (typeof RUNTIMES)[number];

export interface CatelogManifest {
  schemaVersion: number;
  agent: { name: string; tagline?: string; runtime: Runtime[] };
  maintainer: { github?: string; name?: string; website?: string; contact?: string };
  install: { command?: string; docs?: string; prerequisites: string[] };
  stack: { models: string[]; frameworks: string[]; languages: string[] };
  requirements: { env: string[] };
}

export interface ManifestIssue {
  path: string;
  message: string;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const ENV_RE = /^[A-Z][A-Z0-9_]*$/;
const GH_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** Validate a parsed TOML object. Returns the normalised manifest only when there are no issues. */
export function validateManifest(raw: unknown): { manifest: CatelogManifest | null; issues: ManifestIssue[] } {
  const issues: ManifestIssue[] = [];
  const bad = (path: string, message: string) => issues.push({ path, message });

  if (!isObj(raw)) return { manifest: null, issues: [{ path: "", message: "The file must be a TOML table." }] };

  const str = (o: Obj, key: string, path: string, max: number, required = false): string | undefined => {
    const v = o[key];
    if (v === undefined) {
      if (required) bad(path, "is required.");
      return undefined;
    }
    if (typeof v !== "string" || !v.trim()) {
      bad(path, "must be a non-empty string.");
      return undefined;
    }
    if (v.length > max) {
      bad(path, `must be ${max} characters or fewer.`);
      return undefined;
    }
    return v.trim();
  };

  const url = (o: Obj, key: string, path: string): string | undefined => {
    const v = str(o, key, path, 300);
    if (!v) return undefined;
    try {
      if (new URL(v).protocol !== "https:") throw new Error();
      return v;
    } catch {
      bad(path, "must be an https:// URL.");
      return undefined;
    }
  };

  const list = (
    o: Obj,
    key: string,
    path: string,
    opts: { max: number; item: number; test?: (s: string) => boolean; hint?: string },
  ): string[] => {
    const v = o[key];
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
      bad(path, "must be a list of strings.");
      return [];
    }
    if (v.length > opts.max) {
      bad(path, `can have at most ${opts.max} entries.`);
      return [];
    }
    const out: string[] = [];
    for (const x of v as string[]) {
      const s = x.trim();
      if (!s || s.length > opts.item || (opts.test && !opts.test(s))) {
        bad(path, opts.hint ?? `has an invalid entry "${x.slice(0, 40)}".`);
        return [];
      }
      out.push(s);
    }
    return out;
  };

  const table = (key: string, required = false): Obj => {
    const v = raw[key];
    if (v === undefined) {
      if (required) bad(key, "section is required.");
      return {};
    }
    if (!isObj(v)) {
      bad(key, "must be a table.");
      return {};
    }
    return v;
  };

  const schemaVersion = raw.schema_version;
  if (schemaVersion !== 1) bad("schema_version", "must be 1.");

  // [agent]
  const a = table("agent", true);
  const name = str(a, "name", "agent.name", 60, true);
  const tagline = str(a, "tagline", "agent.tagline", 140);
  let runtime: Runtime[] = [];
  if (a.runtime === undefined) bad("agent.runtime", "is required.");
  else if (
    !Array.isArray(a.runtime) ||
    !a.runtime.length ||
    a.runtime.some((r) => typeof r !== "string" || !(RUNTIMES as readonly string[]).includes(r))
  )
    bad("agent.runtime", `must be a list using: ${RUNTIMES.join(", ")}.`);
  else runtime = [...new Set(a.runtime as Runtime[])];

  // [maintainer]
  const m = table("maintainer");
  const github = str(m, "github", "maintainer.github", 39);
  if (github && !GH_RE.test(github)) bad("maintainer.github", "must be a GitHub username or organisation.");
  const mName = str(m, "name", "maintainer.name", 80);
  const website = url(m, "website", "maintainer.website");
  const contact = str(m, "contact", "maintainer.contact", 120);

  // [install]
  const i = table("install");
  const command = str(i, "command", "install.command", 200);
  const docs = url(i, "docs", "install.docs");
  const prerequisites = list(i, "prerequisites", "install.prerequisites", { max: 10, item: 120 });

  // [stack]
  const s = table("stack");
  const models = list(s, "models", "stack.models", { max: 15, item: 60 });
  const frameworks = list(s, "frameworks", "stack.frameworks", { max: 15, item: 60 });
  const languages = list(s, "languages", "stack.languages", { max: 8, item: 30 });

  // [requirements]: variable NAMES only, never values.
  const r = table("requirements");
  const env = list(r, "env", "requirements.env", {
    max: 30,
    item: 80,
    test: (x) => ENV_RE.test(x),
    hint: "env names must look like OPENAI_API_KEY (uppercase, digits, underscores). Never put values here.",
  });

  if (issues.length || !name) return { manifest: null, issues };
  return {
    issues,
    manifest: {
      schemaVersion: 1,
      agent: { name, tagline, runtime },
      maintainer: { github, name: mName, website, contact },
      install: { command, docs, prerequisites },
      stack: { models, frameworks, languages },
      requirements: { env },
    },
  };
}

/** SPDX ids accepted as a "legal" licence. GitHub reports NOASSERTION for unrecognised/custom licences. */
const ACCEPTED_LICENSES = new Set([
  "MIT",
  "MIT-0",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "BSD-3-Clause-Clear",
  "0BSD",
  "ISC",
  "Zlib",
  "Unlicense",
  "CC0-1.0",
  "MPL-2.0",
  "EPL-2.0",
  "BSL-1.0",
  "GPL-2.0",
  "GPL-3.0",
  "LGPL-2.1",
  "LGPL-3.0",
  "AGPL-3.0",
  "GPL-2.0-only",
  "GPL-3.0-only",
  "LGPL-2.1-only",
  "LGPL-3.0-only",
  "AGPL-3.0-only",
  "GPL-2.0-or-later",
  "GPL-3.0-or-later",
  "AGPL-3.0-or-later",
]);

export function isAcceptedLicense(spdx: string | null | undefined): boolean {
  return !!spdx && ACCEPTED_LICENSES.has(spdx);
}

/** What a self-hosted agent does. Devs pick up to 3 on the Profile step (never typed into catelog.toml). */
export const AGENT_CATEGORIES = [
  { id: "personal-assistant", label: "Personal assistant" },
  { id: "research", label: "Research" },
  { id: "job-search", label: "Job search" },
  { id: "coding", label: "Coding" },
  { id: "data-analysis", label: "Data analysis" },
  { id: "automation", label: "Automation" },
  { id: "browser-automation", label: "Browser automation" },
  { id: "email-calendar", label: "Email & calendar" },
  { id: "knowledge-base", label: "Knowledge base" },
  { id: "customer-support", label: "Customer support" },
  { id: "writing", label: "Writing" },
  { id: "sales-marketing", label: "Sales & marketing" },
  { id: "social-media", label: "Social media" },
  { id: "finance", label: "Finance" },
  { id: "legal", label: "Legal" },
  { id: "ecommerce", label: "E-commerce" },
  { id: "devops", label: "DevOps" },
  { id: "security", label: "Security" },
  { id: "education", label: "Education" },
  { id: "health", label: "Health" },
  { id: "voice", label: "Voice" },
  { id: "image-video", label: "Image & video" },
  { id: "productivity", label: "Productivity" },
  { id: "other", label: "Other" },
] as const;

export const MAX_CATEGORIES = 3;

export const RUNTIME_LABELS: Record<Runtime, string> = {
  cli: "CLI",
  docker: "Docker",
  desktop: "Desktop",
  mcp: "MCP",
  server: "Server",
  daemon: "Daemon",
  other: "Other",
};

export const ENV_NAME_RE = ENV_RE;
