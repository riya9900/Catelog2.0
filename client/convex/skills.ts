import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { components } from "./_generated/api";
import {
  SKILL_CATEGORIES,
  SKILL_DESCRIPTION_MAX,
  SKILL_LOGO_COLORS,
  SKILL_NAME_MAX,
  SKILL_NAME_RE,
  SKILL_REVIEW_HOURS,
} from "../src/lib/skill-meta";

const CATEGORY_IDS = new Set<string>(SKILL_CATEGORIES.map((c) => c.id));
const LOGO_COLORS = new Set<string>(SKILL_LOGO_COLORS);
const MAX_SKILL_MD_CHARS = 200_000;
const REVIEW_MS = SKILL_REVIEW_HOURS * 60 * 60 * 1000;
const PROMOTE_BATCH = 100;
const REPO_URL_RE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/i;
const PKG_URL_RE = /^https:\/\/[^\s]+\.zip$/i;

const checkArg = v.object({
  id: v.string(),
  label: v.string(),
  level: v.union(v.literal("pass"), v.literal("warn"), v.literal("fail")),
  message: v.string(),
});

const sourceArg = v.union(
  v.object({
    type: v.literal("github"),
    repoUrl: v.string(),
    repoFullName: v.string(),
    branch: v.string(),
    path: v.string(),
    commitSha: v.optional(v.string()),
  }),
  v.object({
    type: v.literal("zip"),
    fileName: v.string(),
    packageUrl: v.optional(v.string()),
    path: v.string(),
  }),
);

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "skill";

/**
 * Publish a skill. It is listed right away and stays "under_review" for 48 hours while Catelog checks it.
 * Skills are free listings: Catelog never runs or hosts them.
 */
export const register = mutation({
  args: {
    name: v.string(),
    description: v.string(),
    categories: v.array(v.string()),
    license: v.string(),
    version: v.optional(v.string()),
    source: sourceArg,
    skillMd: v.string(),
    compatibility: v.optional(v.string()),
    allowedTools: v.optional(v.string()),
    fileCount: v.number(),
    sizeBytes: v.number(),
    checks: v.array(checkArg),
    logoColor: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Please sign in to publish a skill.");

    const name = args.name.trim();
    if (!name || name.length > SKILL_NAME_MAX || !SKILL_NAME_RE.test(name)) {
      throw new Error("The skill name must be lowercase letters, numbers and hyphens.");
    }
    const description = args.description.trim();
    if (description.length < 10 || description.length > SKILL_DESCRIPTION_MAX) {
      throw new Error(`The description must be 10 to ${SKILL_DESCRIPTION_MAX} characters.`);
    }
    const categories = [...new Set(args.categories)];
    if (categories.length < 1 || categories.length > 3 || !categories.every((c) => CATEGORY_IDS.has(c))) {
      throw new Error("Pick 1 to 3 categories.");
    }
    const license = args.license.trim().slice(0, 80);
    if (!license) throw new Error("Choose a license.");
    if (!LOGO_COLORS.has(args.logoColor)) throw new Error("Invalid logo colour.");
    if (args.checks.some((c) => c.level === "fail")) throw new Error("Fix the failing checks before publishing.");
    if (!args.skillMd.trim()) throw new Error("SKILL.md is empty.");

    const src = args.source;
    let source: typeof src;
    let sourceKey = "";
    if (src.type === "github") {
      const repoUrl = src.repoUrl.trim().replace(/\.git$/i, "");
      if (!REPO_URL_RE.test(repoUrl)) throw new Error("Use a public GitHub repository URL.");
      const path = src.path.replace(/^\/+|\/+$/g, "").slice(0, 300);
      source = { ...src, repoUrl, repoFullName: src.repoFullName.slice(0, 140), branch: src.branch.slice(0, 200), path };
      sourceKey = `${src.repoFullName.toLowerCase()}:${path.toLowerCase()}`;
      const dupe = await ctx.db.query("skills").withIndex("by_sourceKey", (q) => q.eq("sourceKey", sourceKey)).first();
      if (dupe && dupe.status !== "removed") throw new Error("This skill is already listed.");
    } else {
      if (src.packageUrl && !PKG_URL_RE.test(src.packageUrl)) throw new Error("Invalid package URL.");
      source = { ...src, fileName: src.fileName.slice(0, 120), path: src.path.slice(0, 300) };
    }

    // Slugs are marketplace-wide; the skill name itself may repeat between creators.
    const base = slugify(name);
    let slug = base;
    for (let i = 2; i <= 50; i++) {
      const taken = await ctx.db.query("skills").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
      if (!taken) break;
      slug = `${base}-${i}`;
    }

    const now = Date.now();
    const skillId = await ctx.db.insert("skills", {
      ownerId: identity.subject,
      slug,
      name,
      description,
      categories,
      license,
      version: args.version?.trim().slice(0, 40) || undefined,
      source,
      sourceKey,
      skillMd: args.skillMd.slice(0, MAX_SKILL_MD_CHARS),
      compatibility: args.compatibility?.trim().slice(0, 500) || undefined,
      allowedTools: args.allowedTools?.trim().slice(0, 500) || undefined,
      fileCount: Math.max(0, Math.floor(args.fileCount)),
      sizeBytes: Math.max(0, Math.floor(args.sizeBytes)),
      checks: args.checks.slice(0, 30).map((c) => ({ ...c, message: c.message.slice(0, 300) })),
      logoColor: args.logoColor,
      status: "under_review",
      reviewEndsAt: now + REVIEW_MS,
      legalAcceptedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    return { skillId, slug, reviewEndsAt: now + REVIEW_MS };
  },
});

/** The signed-in creator's skills, newest first. The SKILL.md body is left out; lists don't need it. */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const rows = await ctx.db
      .query("skills")
      .withIndex("by_owner", (q) => q.eq("ownerId", identity.subject))
      .order("desc")
      .take(200);
    return rows
      .filter((s) => s.status !== "removed")
      .map(({ skillMd: _skillMd, ...s }) => s);
  },
});

/** Take your own skill off the marketplace. */
export const remove = mutation({
  args: { skillId: v.id("skills") },
  handler: async (ctx, { skillId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Please sign in.");
    const skill = await ctx.db.get(skillId);
    if (!skill || skill.ownerId !== identity.subject) throw new Error("Skill not found.");
    await ctx.db.patch(skillId, { status: "removed", updatedAt: Date.now() });
    return { skillId };
  },
});

/** Hourly: skills whose 48-hour review window has closed become fully published. */
export const promoteReviewed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const due = await ctx.db
      .query("skills")
      .withIndex("by_status_reviewEndsAt", (q) => q.eq("status", "under_review").lte("reviewEndsAt", Date.now()))
      .take(PROMOTE_BATCH);
    for (const s of due) await ctx.db.patch(s._id, { status: "published", updatedAt: Date.now() });
    return { promoted: due.length };
  },
});

/**
 * Every live skill (under review or published) as one lean row for the marketplace table.
 * Rows share the agents' column shape so the same grid can show both.
 */
export const listMarketplace = query({
  args: {},
  handler: async (ctx) => {
    const live: Doc<"skills">[] = [];
    for (const status of ["published", "under_review"] as const) {
      live.push(...(await ctx.db.query("skills").withIndex("by_status_reviewEndsAt", (q) => q.eq("status", status)).take(500)));
    }
    return live
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((s) => ({
        id: s._id as string,
        slug: s.slug,
        name: s.name,
        description: s.description,
        categories: s.categories,
        logoColor: s.logoColor,
        license: s.license,
        underReview: s.status === "under_review",
        sourceUrl:
          s.source.type === "github" ? `${s.source.repoUrl}/tree/${s.source.branch}${s.source.path ? `/${s.source.path}` : ""}` : null,
        ratingAvg: s.ratingAvg ?? 0,
        ratingCount: s.ratingCount ?? 0,
        createdAt: s.createdAt,
      }));
  },
});

/** One skill for its page, with the creator's name. Removed skills are not found. */
export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const s = await ctx.db.query("skills").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
    if (!s || s.status === "removed") return null;
    const owner = await (ctx as any)
      .runQuery(components.betterAuth.adapter.findOne, { model: "user", where: [{ field: "_id", value: s.ownerId }] })
      .catch(() => null);
    const { ownerId: _o, legalAcceptedAt: _l, sourceKey: _k, ...pub } = s;
    return {
      ...pub,
      ratingAvg: s.ratingAvg ?? 0,
      ratingCount: s.ratingCount ?? 0,
      owner: { name: (owner?.name as string | undefined) ?? "Unknown creator", image: (owner?.image as string | null | undefined) ?? null },
    };
  },
});

/** Slim list of live skills for the search bar, which ranks them in the browser. Public fields only. */
export const listForSearch = query({
  args: {},
  handler: async (ctx) => {
    const live: Doc<"skills">[] = [];
    for (const status of ["published", "under_review"] as const) {
      live.push(...(await ctx.db.query("skills").withIndex("by_status_reviewEndsAt", (q) => q.eq("status", status)).take(500)));
    }
    return live.map((s) => ({
      id: s._id as string,
      slug: s.slug,
      name: s.name,
      tags: s.categories,
      logoColor: s.logoColor,
      ratingAvg: s.ratingAvg ?? 0,
      ratingCount: s.ratingCount ?? 0,
      blurb: s.description.slice(0, 320),
    }));
  },
});
