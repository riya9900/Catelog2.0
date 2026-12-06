/** Shared (client, server and Convex) constants for skill listings. */

export const SKILL_CATEGORIES = [
  { id: "backend", label: "Backend" },
  { id: "frontend", label: "Frontend" },
  { id: "fullstack", label: "Full-stack" },
  { id: "mobile", label: "Mobile" },
  { id: "design", label: "Design" },
  { id: "ui-ux", label: "UI / UX" },
  { id: "video-editing", label: "Video editing" },
  { id: "motion", label: "Motion graphics" },
  { id: "audio-music", label: "Audio & music" },
  { id: "image-generation", label: "Image generation" },
  { id: "architecture", label: "Architecture" },
  { id: "devops", label: "DevOps" },
  { id: "cloud-infra", label: "Cloud & infrastructure" },
  { id: "security", label: "Security" },
  { id: "database", label: "Databases" },
  { id: "data-analysis", label: "Data analysis" },
  { id: "data-engineering", label: "Data engineering" },
  { id: "machine-learning", label: "Machine learning" },
  { id: "ai-agents", label: "AI agents" },
  { id: "research", label: "Research" },
  { id: "writing", label: "Writing" },
  { id: "documentation", label: "Documentation" },
  { id: "testing-qa", label: "Testing & QA" },
  { id: "developer-tools", label: "Developer tools" },
  { id: "automation", label: "Automation" },
  { id: "productivity", label: "Productivity" },
  { id: "marketing-seo", label: "Marketing & SEO" },
  { id: "finance", label: "Finance" },
  { id: "legal", label: "Legal" },
  { id: "education", label: "Education" },
  { id: "game-dev", label: "Game development" },
  { id: "other", label: "Other" },
] as const;

export type SkillCategoryId = (typeof SKILL_CATEGORIES)[number]["id"];

export const SKILL_LICENSES = [
  "MIT",
  "Apache-2.0",
  "BSD-3-Clause",
  "BSD-2-Clause",
  "ISC",
  "MPL-2.0",
  "LGPL-3.0",
  "GPL-3.0",
  "AGPL-3.0",
  "CC-BY-4.0",
  "CC0-1.0",
  "Unlicense",
  "Proprietary",
] as const;

/** Outline colours for the SKILL.md logo; each skill gets one at random. */
export const SKILL_LOGO_COLORS = [
  "#7c3aed",
  "#2563eb",
  "#0891b2",
  "#059669",
  "#65a30d",
  "#d97706",
  "#ea580c",
  "#dc2626",
  "#db2777",
  "#c026d3",
  "#4f46e5",
  "#0d9488",
] as const;

export const randomSkillLogoColor = () => SKILL_LOGO_COLORS[Math.floor(Math.random() * SKILL_LOGO_COLORS.length)];

/** Skill names are identifiers: lowercase letters, digits and single hyphens. */
export const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SKILL_NAME_MAX = 64;
export const SKILL_DESCRIPTION_MAX = 1024;
export const SKILL_DESCRIPTION_MIN = 20;

/** Listings stay under Catelog review for this long after publishing. */
export const SKILL_REVIEW_HOURS = 48;

export const SKILL_ZIP_MAX_BYTES = 10 * 1024 * 1024;

export type CheckLevel = "pass" | "warn" | "fail";

export interface SkillCheck {
  id: string;
  label: string;
  level: CheckLevel;
  message: string;
}
