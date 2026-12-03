"use client";

import Link from "next/link";
import { ArrowRight, Crown, Trophy } from "lucide-react";

/** Violet, interactive "View Leaderboard" card for the sidebar footer. */
export function LeaderboardBanner() {
  return (
    <Link
      href="/leaderboard"
      className="group/lb relative flex h-full flex-col overflow-hidden rounded-lg border border-violet-200 bg-gradient-to-br from-white via-white to-violet-100 px-3 py-4 text-black shadow-2xs transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-300/40 active:translate-y-0"
    >
      {/* shimmer sweep on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/70 opacity-0 blur-sm transition-all duration-700 group-hover/lb:left-[120%] group-hover/lb:opacity-100"
      />

      {/* single vector: an outlined trophy */}
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -right-2 -bottom-3 size-24 text-violet-400/45 transition-transform duration-500 group-hover/lb:scale-110 group-hover/lb:-rotate-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 10h24v14a12 12 0 0 1-24 0V10Z" fill="currentColor" fillOpacity="0.18" />
        <path d="M20 14h-6a6 6 0 0 0 6 10M44 14h6a6 6 0 0 1-6 10" />
        <path d="M32 36v8M24 52h16M26 52l2-8h8l2 8" />
        <path d="M32 16l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6Z" fill="currentColor" fillOpacity="0.5" />
      </svg>

      <div className="relative z-10 flex flex-col">
        <div className="mb-1 flex items-center gap-1.5 text-black">
          <Trophy className="size-3.5 transition-transform duration-300 group-hover/lb:-rotate-12 group-hover/lb:scale-125" />
          <span className="text-sm font-semibold tracking-tight">
            Leaderboard
          </span>
          <Crown className="size-3 text-black opacity-0 transition-all duration-300 group-hover/lb:-translate-y-0.5 group-hover/lb:opacity-100" />
        </div>
        <p className="mb-3 text-[12px] leading-snug text-black">
          See the top performing agents this week.
        </p>
        <span className="mx-auto flex w-fit items-center justify-center gap-1.5 rounded-lg bg-black px-4 py-1.5 text-[10px] font-medium text-white shadow-xs transition-all">
          View Leaderboard
          <ArrowRight className="size-3 transition-transform group-hover/lb:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
