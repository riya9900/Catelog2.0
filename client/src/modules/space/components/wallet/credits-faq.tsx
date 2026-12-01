import { ChevronDown } from "lucide-react";
import { forwardRef } from "react";
import { INR_PER_USD } from "@/lib/topup-pricing";

const ITEMS = [
  {
    q: "How do credits work?",
    a: "100 credits = $1. Credits are spent when you run a cloud agent. Self-hosted agents and skills are free listings and never use credits.",
  },
  {
    q: "How is the bonus calculated?",
    a: "Top-ups above $5 get 5% extra credits, $10 or more gets 10%, and $20 or more gets 20%. The bonus never goes above 20%. A $5 top-up gives exactly 500 credits.",
  },
  {
    q: "Why am I charged in rupees?",
    a: `Payments go through Razorpay in INR at a fixed rate of ₹${INR_PER_USD} per $1, so the price you see never changes with the exchange rate.`,
  },
  {
    q: "What does “On hold” mean?",
    a: "Credits reserved for runs that are still in progress. When a run finishes you are charged its final cost and the rest is released back to your balance.",
  },
];

export const CreditsFaq = forwardRef<HTMLElement>(function CreditsFaq(_, ref) {
  return (
    <section
      ref={ref}
      id="how-credits-work"
      className="scroll-mt-6 rounded-xl border border-neutral-300 bg-white dark:border-neutral-800 dark:bg-neutral-950"
    >
      <div className="border-b border-neutral-300 px-5 py-4 dark:border-neutral-900">
        <h2 className="text-sm font-semibold text-foreground">
          How credits work
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Pricing, bonuses and payments in short.
        </p>
      </div>
      <div className="divide-y divide-neutral-300 dark:divide-neutral-900">
        {ITEMS.map((item) => (
          <details
            key={item.q}
            className="group px-5 [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 text-sm text-foreground">
              {item.q}
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <p className="pb-4 text-xs leading-relaxed text-muted-foreground">
              {item.a}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
});
