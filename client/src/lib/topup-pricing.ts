/**
 * Wallet top-up pricing. The single source of truth for credits and bonus:
 * Convex (convex/razorpay.ts) uses it to price an order, the wallet page uses it only to display the quote.
 *
 * 1 USD = 100 credits. Charged in INR at a fixed rate so the amount never moves with the market.
 * Bonus: above $5 → 5%, from $10 → 10%, from $20 → 20% (never more than 20%).
 */

export const CREDITS_PER_USD = 100;
/** Fixed rate, rounded up from the market rate on purpose so a quote never changes between page and checkout. */
export const INR_PER_USD = 100;
export const MIN_TOPUP_USD = 5;
export const MAX_TOPUP_USD = 1000;
export const TOPUP_PRESETS_USD = [5, 10, 20, 50] as const;

/** For display: the bonus ladder, lowest first. */
export const BONUS_TIERS = [
  { label: "Above $5", pct: 5 },
  { label: "$10 and up", pct: 10 },
  { label: "$20 and up", pct: 20 },
] as const;

export function bonusPctFor(amountUsd: number): number {
  if (amountUsd >= 20) return 20;
  if (amountUsd >= 10) return 10;
  if (amountUsd > 5) return 5;
  return 0;
}

export type TopupQuote = {
  amountUsd: number;
  amountInr: number;
  /** Smallest INR unit, what Razorpay is charged. */
  amountPaise: number;
  baseCredits: number;
  bonusPct: number;
  bonusCredits: number;
  totalCredits: number;
};

/** Returns an error message when the amount cannot be topped up, else null. */
export function topupAmountError(amountUsd: number): string | null {
  if (!Number.isFinite(amountUsd)) return "Enter an amount.";
  if (amountUsd < MIN_TOPUP_USD) return `Minimum top-up is $${MIN_TOPUP_USD}.`;
  if (amountUsd > MAX_TOPUP_USD) return `Maximum top-up is $${MAX_TOPUP_USD}.`;
  if (Math.abs(Math.round(amountUsd * 100) - amountUsd * 100) > 1e-6)
    return "Use at most 2 decimal places.";
  return null;
}

export function quoteTopup(amountUsd: number): TopupQuote {
  const error = topupAmountError(amountUsd);
  if (error) throw new Error(error);
  const baseCredits = Math.round(amountUsd * CREDITS_PER_USD);
  const bonusPct = bonusPctFor(amountUsd);
  const bonusCredits = Math.floor((baseCredits * bonusPct) / 100);
  const amountPaise = Math.round(amountUsd * INR_PER_USD * 100);
  return {
    amountUsd,
    amountInr: amountPaise / 100,
    amountPaise,
    baseCredits,
    bonusPct,
    bonusCredits,
    totalCredits: baseCredits + bonusCredits,
  };
}
