import { ConvexError, v } from "convex/values";
import { quoteTopup, topupAmountError } from "../src/lib/topup-pricing";
import { components, internal } from "./_generated/api";
import {
  action,
  internalMutation,
  type MutationCtx,
} from "./_generated/server";
import { recordTx } from "./ledger";

/**
 * Razorpay top-ups, TEST MODE ONLY.
 * Flow: createOrder (prices the order, stores it) → Razorpay Checkout in the browser →
 * verifyPayment (HMAC signature) or the /razorpay/webhook http route → creditTopup (internal, idempotent).
 * Convex env: RAZORPAY_KEY_ID (must be rzp_test_*), RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET.
 */

function testKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET ?? "";
  if (!keyId || !keySecret)
    throw new ConvexError("Payments are not configured yet.");
  // Hard guard: this app only ever talks to Razorpay test mode. A live key is refused.
  if (!keyId.startsWith("rzp_test_"))
    throw new ConvexError("Only Razorpay test-mode keys are allowed.");
  return { keyId, keySecret };
}

async function hmacSha256Hex(secret: string, message: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** Constant-time string compare. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyWebhookSignature(
  rawBody: string,
  signature: string,
) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  return safeEqual(await hmacSha256Hex(secret, rawBody), signature);
}

export const createOrder = action({
  args: { amountUsd: v.number() },
  handler: async (ctx, { amountUsd }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Please sign in to top up.");
    const amountError = topupAmountError(amountUsd);
    if (amountError) throw new ConvexError(amountError);
    const quote = quoteTopup(amountUsd);
    const { keyId, keySecret } = testKeys();

    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: quote.amountPaise,
        currency: "INR",
        receipt: `topup_${Date.now()}`,
        notes: {
          userId: identity.subject,
          credits: String(quote.totalCredits),
          usd: String(quote.amountUsd),
        },
      }),
    });
    if (!res.ok) {
      console.error("Razorpay order failed", res.status, await res.text());
      throw new ConvexError("Could not start the payment. Please try again.");
    }
    const order = (await res.json()) as {
      id: string;
      amount: number;
      currency: string;
    };

    await ctx.runMutation(internal.razorpay.recordOrder, {
      orderId: order.id,
      userId: identity.subject,
      amountUsd: quote.amountUsd,
      amountPaise: order.amount,
      currency: order.currency,
      baseCredits: quote.baseCredits,
      bonusPct: quote.bonusPct,
      bonusCredits: quote.bonusCredits,
      totalCredits: quote.totalCredits,
    });

    return {
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      keyId,
      totalCredits: quote.totalCredits,
      email: identity.email ?? undefined,
      name: identity.name ?? undefined,
    };
  },
});

export const verifyPayment = action({
  args: { orderId: v.string(), paymentId: v.string(), signature: v.string() },
  handler: async (
    ctx,
    args,
  ): Promise<{ credits: number; alreadyCredited: boolean }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Please sign in.");
    const { keySecret } = testKeys();
    const expected = await hmacSha256Hex(
      keySecret,
      `${args.orderId}|${args.paymentId}`,
    );
    if (!safeEqual(expected, args.signature))
      throw new ConvexError("Payment could not be verified.");

    return await ctx.runMutation(internal.razorpay.creditTopup, {
      orderId: args.orderId,
      paymentId: args.paymentId,
      userId: identity.subject,
    });
  },
});

export const recordOrder = internalMutation({
  args: {
    orderId: v.string(),
    userId: v.string(),
    amountUsd: v.number(),
    amountPaise: v.number(),
    currency: v.string(),
    baseCredits: v.number(),
    bonusPct: v.number(),
    bonusCredits: v.number(),
    totalCredits: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("payment_orders", {
      ...args,
      status: "created",
      createdAt: Date.now(),
    });
  },
});

async function orderById(ctx: MutationCtx, orderId: string) {
  return ctx.db
    .query("payment_orders")
    .withIndex("by_order", (q) => q.eq("orderId", orderId))
    .unique();
}

/** Grants the credits priced on the order. Safe to call twice (checkout handler + webhook): credits once. */
export const creditTopup = internalMutation({
  args: {
    orderId: v.string(),
    paymentId: v.string(),
    userId: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ credits: number; alreadyCredited: boolean }> => {
    const order = await orderById(ctx, args.orderId);
    if (!order) throw new ConvexError("Unknown payment order.");
    if (args.userId && args.userId !== order.userId)
      throw new ConvexError("This payment belongs to another account.");
    if (order.status === "paid")
      return { credits: order.totalCredits, alreadyCredited: true };

    const user = await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "_id", value: order.userId }],
    });
    if (!user) throw new ConvexError("User not found.");
    const newCredits =
      Number((user as { credits?: number }).credits ?? 0) + order.totalCredits;

    await ctx.runMutation(components.betterAuth.adapter.updateOne, {
      input: {
        model: "user",
        where: [{ field: "_id", value: order.userId }],
        update: { credits: newCredits, updatedAt: Date.now() },
      },
    });
    await ctx.db.patch(order._id, {
      status: "paid",
      paymentId: args.paymentId,
      paidAt: Date.now(),
    });
    await recordTx(ctx, {
      userId: order.userId,
      type: "topup",
      direction: "credit",
      credits: order.totalCredits,
      balanceAfter: newCredits,
      status: "success",
      ref: order.orderId,
      note:
        order.bonusCredits > 0
          ? `Razorpay top-up ₹${order.amountPaise / 100} (incl. +${order.bonusCredits} bonus)`
          : `Razorpay top-up ₹${order.amountPaise / 100}`,
    });
    return { credits: order.totalCredits, alreadyCredited: false };
  },
});

export const markOrderFailed = internalMutation({
  args: { orderId: v.string() },
  handler: async (ctx, { orderId }) => {
    const order = await orderById(ctx, orderId);
    if (order && order.status === "created")
      await ctx.db.patch(order._id, { status: "failed" });
  },
});
