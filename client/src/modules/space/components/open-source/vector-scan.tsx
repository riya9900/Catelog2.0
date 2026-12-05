"use client";

import { motion } from "framer-motion";

const COLS = 14;
const ROWS = 8;
const W = 252;
const H = 150;
const SWEEP = 2.2; // seconds per pass

// Deterministic jitter so the point cloud looks organic but never flickers between renders.
const jitter = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const POINTS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const c = i % COLS;
  const r = Math.floor(i / COLS);
  return {
    x: 10 + (c / (COLS - 1)) * (W - 20) + (jitter(i, 1) - 0.5) * 8,
    y: 10 + (r / (ROWS - 1)) * (H - 20) + (jitter(i, 2) - 0.5) * 8,
    size: 1.2 + jitter(i, 3) * 1.3,
  };
});

// Link each point to its right and lower neighbour for a faint embedding-space mesh.
const LINKS = POINTS.flatMap((p, i) => {
  const out: { a: (typeof POINTS)[number]; b: (typeof POINTS)[number] }[] = [];
  if (i % COLS < COLS - 1 && jitter(i, 4) > 0.35) out.push({ a: p, b: POINTS[i + 1] });
  if (i + COLS < POINTS.length && jitter(i, 5) > 0.55) out.push({ a: p, b: POINTS[i + COLS] });
  return out;
});

/** A point cloud with a scan beam sweeping across it; each point lights up as the beam passes. */
export function VectorScan({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role="img"
      aria-label="Scanning the repository"
    >
      <defs>
        <linearGradient id="vs-beam" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      {LINKS.map((l, i) => (
        <line
          key={i}
          x1={l.a.x}
          y1={l.a.y}
          x2={l.b.x}
          y2={l.b.y}
          stroke="currentColor"
          strokeOpacity={0.12}
          strokeWidth={0.6}
        />
      ))}

      {POINTS.map((p, i) => (
        <motion.circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={p.size}
          fill="currentColor"
          initial={{ opacity: 0.22 }}
          animate={{ opacity: [0.22, 1, 0.22], r: [p.size, p.size * 1.9, p.size] }}
          transition={{
            duration: 0.9,
            delay: (p.x / (W + 40)) * SWEEP, // the beam's leading edge reaches this point
            repeat: Infinity,
            repeatDelay: SWEEP - 0.9,
            ease: "easeOut",
          }}
        />
      ))}

      <motion.g
        initial={{ x: -40 }}
        animate={{ x: W }}
        transition={{ duration: SWEEP, repeat: Infinity, ease: "linear" }}
      >
        <rect x={0} y={0} width={40} height={H} fill="url(#vs-beam)" />
        <line x1={40} y1={0} x2={40} y2={H} stroke="currentColor" strokeWidth={1.2} strokeOpacity={0.85} />
      </motion.g>
    </svg>
  );
}
