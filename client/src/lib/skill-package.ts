import { parse as parseYaml, YAMLParseError } from "yaml";
import {
  SKILL_DESCRIPTION_MAX,
  SKILL_DESCRIPTION_MIN,
  SKILL_NAME_MAX,
  SKILL_NAME_RE,
  type SkillCheck,
} from "./skill-meta";

/** Server-side parsing and validation of a SKILL.md file. */

export const MAX_SKILL_MD_BYTES = 256 * 1024;
export const MAX_PACKAGE_BYTES = 25 * 1024 * 1024;
export const MAX_PACKAGE_FILES = 500;

export interface SkillFrontmatter {
  name: string | null;
  description: string | null;
  license: string | null;
  compatibility: string | null;
  allowedTools: string | null;
  version: string | null;
}

export interface ParsedSkillMd {
  /** True only when the YAML frontmatter parsed. */
  frontmatterOk: boolean;
  frontmatter: SkillFrontmatter;
  body: string;
  checks: SkillCheck[];
}

const FM_RE = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

const asText = (v: unknown, max: number): string | null => {
  if (v === undefined || v === null) return null;
  const s = Array.isArray(v) ? v.join(" ") : String(v);
  const t = s.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

export interface PackageStats {
  fileCount: number;
  totalBytes: number;
  /** Folder name that holds the SKILL.md ("" when it sits at the package root). */
  folderName: string;
  hasScripts: boolean;
}

/** Parse SKILL.md and run the checks that don't depend on anything but the file and its folder. */
export function parseSkillMd(text: string, stats: PackageStats): ParsedSkillMd {
  const checks: SkillCheck[] = [];
  const add = (id: string, label: string, level: SkillCheck["level"], message: string) =>
    checks.push({ id, label, level, message });

  const empty: SkillFrontmatter = {
    name: null,
    description: null,
    license: null,
    compatibility: null,
    allowedTools: null,
    version: null,
  };

  const match = FM_RE.exec(text);
  if (!match) {
    add("frontmatter", "YAML frontmatter", "fail", "SKILL.md must start with a --- block containing name and description.");
    return { frontmatterOk: false, frontmatter: empty, body: text, checks };
  }

  let raw: unknown;
  try {
    raw = parseYaml(match[1]);
  } catch (e) {
    const msg = e instanceof YAMLParseError ? `line ${e.linePos?.[0]?.line ?? "?"}: ${e.message.split("\n")[0]}` : "invalid YAML";
    add("frontmatter", "YAML frontmatter", "fail", `The frontmatter is not valid YAML (${msg}).`);
    return { frontmatterOk: false, frontmatter: empty, body: text.slice(match[0].length), checks };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    add("frontmatter", "YAML frontmatter", "fail", "The frontmatter must be a YAML mapping of keys to values.");
    return { frontmatterOk: false, frontmatter: empty, body: text.slice(match[0].length), checks };
  }
  add("frontmatter", "YAML frontmatter", "pass", "Valid YAML frontmatter.");

  const o = raw as Record<string, unknown>;
  const meta = (o.metadata && typeof o.metadata === "object" ? (o.metadata as Record<string, unknown>) : {}) as Record<string, unknown>;
  const fm: SkillFrontmatter = {
    name: asText(o.name, 200),
    description: asText(o.description, 5000),
    license: asText(o.license, 120),
    compatibility: asText(o.compatibility, 500),
    allowedTools: asText(o["allowed-tools"] ?? o.allowed_tools, 500),
    version: asText(o.version ?? meta.version, 40),
  };
  const body = text.slice(match[0].length).trim();

  // name
  if (!fm.name) {
    add("name", "Name", "fail", "`name` is required.");
  } else if (fm.name.length > SKILL_NAME_MAX) {
    add("name", "Name", "fail", `\`name\` must be ${SKILL_NAME_MAX} characters or fewer.`);
  } else if (!SKILL_NAME_RE.test(fm.name)) {
    add("name", "Name", "fail", "`name` may only use lowercase letters, numbers and single hyphens (e.g. pdf-editor).");
  } else if (stats.folderName && stats.folderName.toLowerCase() !== fm.name) {
    add("name", "Name", "warn", `\`name\` is "${fm.name}" but the folder is "${stats.folderName}". They should match.`);
  } else {
    add("name", "Name", "pass", `"${fm.name}" is a valid skill name.`);
  }

  // description
  if (!fm.description) {
    add("description", "Description", "fail", "`description` is required. It tells the agent when to use the skill.");
  } else if (fm.description.length > SKILL_DESCRIPTION_MAX) {
    add("description", "Description", "fail", `\`description\` must be ${SKILL_DESCRIPTION_MAX} characters or fewer.`);
  } else if (fm.description.length < SKILL_DESCRIPTION_MIN) {
    add("description", "Description", "warn", "The description is very short. Say what the skill does and when to use it.");
  } else {
    add("description", "Description", "pass", "Describes what the skill does.");
  }

  if (fm.compatibility === null && o.compatibility !== undefined) {
    add("compatibility", "Compatibility", "warn", "`compatibility` is empty or not text.");
  } else if (fm.compatibility) {
    add("compatibility", "Compatibility", "pass", fm.compatibility);
  } else {
    add("compatibility", "Compatibility", "pass", "No special requirements declared. Works with any agent that reads SKILL.md.");
  }

  // instructions
  if (body.length < 40) {
    add("body", "Instructions", "fail", "The part after the frontmatter is empty. Add the instructions the agent should follow.");
  } else {
    add("body", "Instructions", "pass", `${body.length.toLocaleString()} characters of instructions.`);
  }

  // package
  if (stats.fileCount > MAX_PACKAGE_FILES) {
    add("size", "Package size", "fail", `The skill folder has ${stats.fileCount} files. The limit is ${MAX_PACKAGE_FILES}.`);
  } else if (stats.totalBytes > MAX_PACKAGE_BYTES) {
    add("size", "Package size", "fail", `The skill folder is over ${MAX_PACKAGE_BYTES / 1024 / 1024} MB.`);
  } else {
    add("size", "Package size", "pass", `${stats.fileCount} file${stats.fileCount === 1 ? "" : "s"}, ${formatBytes(stats.totalBytes)}.`);
  }

  if (stats.hasScripts) {
    add("scripts", "Bundled scripts", "warn", "This skill ships executable scripts. They get extra attention during the 48-hour review.");
  }

  return { frontmatterOk: true, frontmatter: fm, body, checks };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const SCRIPT_RE = /\.(sh|bash|zsh|ps1|bat|cmd|py|js|mjs|cjs|ts|rb|pl|exe|dll|so)$/i;
export const looksLikeScript = (path: string) => SCRIPT_RE.test(path);
