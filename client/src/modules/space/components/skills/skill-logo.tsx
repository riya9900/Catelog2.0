import React from "react";

/**
 * The logo every skill shares: a document outline with SKILL.md written inside it.
 * Only the colour changes, and it is outline-only so it works on light and dark backgrounds.
 */
export function SkillLogo({ color, className }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 48 56" fill="none" role="img" aria-label="Skill" className={className}>
      {/* page with a folded corner */}
      <path
        d="M9 4.5h20.5L40 15v34.5a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-42a3 3 0 0 1 3-3Z"
        stroke={color}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M29.5 4.5V12a3 3 0 0 0 3 3H40" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
      <text
        x="23"
        y="33"
        textAnchor="middle"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
        fontSize="8.6"
        fontWeight="700"
        letterSpacing="0.2"
        fill={color}
      >
        SKILL
      </text>
      <text
        x="23"
        y="42.5"
        textAnchor="middle"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
        fontSize="8.6"
        fontWeight="700"
        letterSpacing="0.2"
        fill={color}
      >
        .md
      </text>
    </svg>
  );
}
