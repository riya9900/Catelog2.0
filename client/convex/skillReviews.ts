import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { components } from "./_generated/api";
import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";

/** Reviews for skills. Same rules as agent reviews, except nothing has to be "run" first: any signed-in user can review. */

const MAX_COMMENT = 1000;

async function userImage(ctx: unknown, userId: string): Promise<string | undefined> {
  const u = await (ctx as any)
    .runQuery(components.betterAuth.adapter.findOne, { model: "user", where: [{ field: "_id", value: userId }] })
    .catch(() => null);
  return (u?.image as string | null | undefined) || undefined;
}

const bySlug = (ctx: Pick<QueryCtx, "db">, slug: string) =>
  ctx.db.query("skills").withIndex("by_slug", (q) => q.eq("slug", slug)).first();

async function applyRating(ctx: MutationCtx, skill: Doc<"skills">, change: { add?: number; remove?: number }) {
  const count = skill.ratingCount ?? 0;
  const sum = (skill.ratingAvg ?? 0) * count;
  const newCount = Math.max(0, count + (change.add !== undefined ? 1 : 0) - (change.remove !== undefined ? 1 : 0));
  const newSum = sum + (change.add ?? 0) - (change.remove ?? 0);
  await ctx.db.patch(skill._id, {
    ratingAvg: newCount > 0 ? Math.round((newSum / newCount) * 100) / 100 : 0,
    ratingCount: newCount,
  });
}

export const status = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { signedIn: false, canReview: false, isOwner: false, mine: null };
    const skill = await bySlug(ctx, slug);
    if (!skill || skill.status === "removed") return { signedIn: true, canReview: false, isOwner: false, mine: null };
    return { signedIn: true, canReview: true, isOwner: skill.ownerId === identity.subject, mine: null };
  },
});

export const list = query({
  args: { slug: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { slug, paginationOpts }) => {
    const identity = await ctx.auth.getUserIdentity();
    const skill = await bySlug(ctx, slug);
    if (!skill) return { page: [], isDone: true, continueCursor: "" };
    const res = await ctx.db
      .query("skill_reviews")
      .withIndex("by_skill_created", (q) => q.eq("skillId", skill._id))
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(
      res.page.map(async (r) => ({
        id: r._id,
        userName: r.userName,
        userAvatar: r.userAvatar ?? (await userImage(ctx, r.userId)) ?? null,
        rating: r.rating,
        comment: r.comment,
        likes: r.likes ?? 0,
        createdAt: r.createdAt,
        isOwner: r.userId === skill.ownerId,
        isMine: identity?.subject === r.userId,
      })),
    );
    return { ...res, page };
  },
});

export const create = mutation({
  args: { slug: v.string(), rating: v.number(), comment: v.string() },
  handler: async (ctx, { slug, rating, comment }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "UNAUTHENTICATED", message: "Please sign in to leave a review." });
    if (!Number.isInteger(rating * 2) || rating < 1 || rating > 5)
      throw new ConvexError({ code: "BAD_RATING", message: "Pick a rating from 1 to 5 stars (halves allowed)." });
    const text = comment.trim();
    if (text.length < 1 || text.length > MAX_COMMENT)
      throw new ConvexError({ code: "BAD_COMMENT", message: `Write 1 to ${MAX_COMMENT} characters.` });
    const skill = await bySlug(ctx, slug);
    if (!skill || skill.status === "removed") throw new ConvexError({ code: "NOT_FOUND", message: "Skill not found." });

    await ctx.db.insert("skill_reviews", {
      skillId: skill._id,
      userId: identity.subject,
      userName: identity.name || identity.email?.split("@")[0] || "User",
      userAvatar: identity.pictureUrl || (await userImage(ctx, identity.subject)) || undefined,
      rating,
      comment: text,
      likes: 0,
      createdAt: Date.now(),
    });
    await applyRating(ctx, skill, { add: rating });
    return { slug };
  },
});

export const remove = mutation({
  args: { slug: v.string(), reviewId: v.id("skill_reviews") },
  handler: async (ctx, { slug, reviewId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "UNAUTHENTICATED", message: "Please sign in." });
    const skill = await bySlug(ctx, slug);
    if (!skill) throw new ConvexError({ code: "NOT_FOUND", message: "Skill not found." });
    const mine = await ctx.db.get(reviewId);
    if (!mine || mine.skillId !== skill._id || mine.userId !== identity.subject)
      throw new ConvexError({ code: "NOT_FOUND", message: "You have no review to delete." });
    await ctx.db.delete(mine._id);
    await applyRating(ctx, skill, { remove: mine.rating });
    return { slug };
  },
});

export const like = mutation({
  args: { reviewId: v.id("skill_reviews"), delta: v.union(v.literal(1), v.literal(-1)) },
  handler: async (ctx, { reviewId, delta }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError({ code: "UNAUTHENTICATED", message: "Please sign in to like reviews." });
    const r = await ctx.db.get(reviewId);
    if (!r) return;
    await ctx.db.patch(reviewId, { likes: Math.max(0, (r.likes ?? 0) + delta) });
  },
});
