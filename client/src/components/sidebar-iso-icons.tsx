import type { SVGProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Isometric line-art icons for the sidebar (blueprint style: thin strokes,
 * white faces, faint construction grid behind). Shapes are authored in 3D,
 * projected isometrically and auto-fitted into the viewBox at module load.
 */

type V2 = readonly [number, number];
type V3 = readonly [number, number, number];
type Kind = "cap" | "side" | "line";
type Prim = { pts: V3[]; kind: Kind; dashed?: boolean; closed?: boolean };
type Plane = "xy" | "xz";

const COS30 = Math.cos(Math.PI / 6);
const proj = ([x, y, z]: V3): V2 => [(x - y) * COS30, (x + y) * 0.5 - z];

const area = (p: V2[]) =>
  p.reduce((a, [x1, y1], i) => {
    const [x2, y2] = p[(i + 1) % p.length];
    return a + x1 * y2 - x2 * y1;
  }, 0) / 2;

const depth = (f: V3[]) => f.reduce((s, [x, y, z]) => s + x + y + z, 0) / f.length;

/** Extrude a 2D polygon. "xy" lies on the floor (extruded up), "xz" stands upright (extruded toward the viewer). */
function extrude(
  plane: Plane,
  poly: V2[],
  w0: number,
  t: number,
  opts: { smooth?: boolean; dashed?: boolean; cap?: boolean } = {},
): Prim[] {
  const p = area(poly) < 0 ? [...poly].reverse() : poly;
  const n = p.length;
  const w1 = w0 + t;
  const to3 = ([u, v]: V2, w: number): V3 => (plane === "xy" ? [u, v, w] : [u, w, v]);
  // An edge is visible when its outward normal faces the iso viewer (1,1,1).
  const vis = p.map((a, i) => {
    const b = p[(i + 1) % n];
    return b[1] - a[1] - (b[0] - a[0]) > 1e-6;
  });
  const dashed = opts.dashed;
  const out: Prim[] = [];

  if (opts.smooth) {
    // Curved outlines: merge each run of visible edges into one silhouette band.
    const start = vis.findIndex((v, i) => v && !vis[(i - 1 + n) % n]);
    const runs: number[][] = [];
    let cur: number[] | null = null;
    for (let k = 0; start >= 0 && k < n; k++) {
      const i = (start + k) % n;
      if (vis[i]) {
        if (!cur) {
          cur = [i];
          runs.push(cur);
        }
        cur.push((i + 1) % n);
      } else cur = null;
    }
    for (const r of runs)
      out.push({
        kind: "side",
        dashed,
        pts: [...r.map((i) => to3(p[i], w0)), ...[...r].reverse().map((i) => to3(p[i], w1))],
      });
  } else {
    const faces = p
      .map((a, i) => (vis[i] ? [a, p[(i + 1) % n]] : null))
      .filter((e): e is V2[] => e !== null)
      .map(([a, b]) => [to3(a, w0), to3(b, w0), to3(b, w1), to3(a, w1)]);
    faces.sort((f, g) => depth(f) - depth(g));
    for (const pts of faces) out.push({ kind: "side", dashed, pts });
  }

  if (opts.cap !== false) out.push({ kind: "cap", dashed, pts: p.map((a) => to3(a, w1)) });
  return out;
}

const face = (kind: "cap" | "side", ...pts: V3[]): Prim => ({ kind, pts });
const line = (pts: V3[], o: { closed?: boolean; dashed?: boolean } = {}): Prim => ({ kind: "line", pts, ...o });

const rect = (u0: number, v0: number, u1: number, v1: number): V2[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
];

const circle = (cu: number, cv: number, r: number, n = 40): V2[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cu + Math.cos(a) * r, cv + Math.sin(a) * r] as const;
  });

/** Rounded rectangle, optionally with a speech-bubble tail at the bottom-left. */
function rounded(u0: number, v0: number, u1: number, v1: number, r: number, tail = false): V2[] {
  const arc = (cu: number, cv: number, from: number): V2[] =>
    Array.from({ length: 6 }, (_, i) => {
      const a = ((from + (i / 5) * 90) * Math.PI) / 180;
      return [cu + Math.cos(a) * r, cv + Math.sin(a) * r] as const;
    });
  return [
    ...arc(u1 - r, v0 + r, -90),
    ...arc(u1 - r, v1 - r, 0),
    ...arc(u0 + r, v1 - r, 90),
    ...arc(u0 + r, v0 + r, 180),
    ...(tail ? ([[u0 + r - 0.5, v0 - 2], [u0 + r + 2, v0]] as V2[]) : []),
  ];
}

/** Lines drawn on an upright (xz) face at depth y. */
const onFace = (y: number, pts: V2[], o?: { closed?: boolean; dashed?: boolean }) =>
  line(pts.map(([u, v]) => [u, y, v] as V3), o);
const onFloor = (z: number, pts: V2[], o?: { closed?: boolean; dashed?: boolean }) =>
  line(pts.map(([u, v]) => [u, v, z] as V3), o);

type Shape = { d: string; kind: Kind; dashed?: boolean };

function build(prims: Prim[], size: number, pad: number): Shape[] {
  const flat = prims.map((p) => p.pts.map(proj));
  const all = flat.flat();
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = (size - pad * 2) / Math.max(maxX - minX, maxY - minY);
  const ox = size / 2 - ((minX + maxX) / 2) * s;
  const oy = size / 2 - ((minY + maxY) / 2) * s;
  return prims.map((p, i) => ({
    kind: p.kind,
    dashed: p.dashed,
    d:
      "M" +
      flat[i].map(([x, y]) => `${(x * s + ox).toFixed(2)} ${(y * s + oy).toFixed(2)}`).join(" L") +
      (p.kind !== "line" || p.closed ? " Z" : ""),
  }));
}

const FILL: Record<Kind, string> = {
  cap: "fill-white dark:fill-neutral-800",
  side: "fill-neutral-50 dark:fill-neutral-900",
  line: "fill-none",
};

export type IsoIconProps = SVGProps<SVGSVGElement> & { grid?: boolean };

function makeIcon(name: string, prims: Prim[], size = 24, pad = 2.5) {
  const shapes = build(prims, size, pad);
  const u = size / 24;
  const gridAt = [size / 6, size / 2, (size * 5) / 6];
  function Icon({ className, grid = false, strokeWidth, ...rest }: IsoIconProps) {
    return (
      <svg
        viewBox={`0 0 ${size} ${size}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth ?? 1.15 * u}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={cn("shrink-0", className)}
        {...rest}
      >
        {grid && (
          <g strokeWidth={0.5 * u} className="opacity-20">
            {gridAt.map((g) => (
              <path key={g} d={`M${g} 0V${size}M0 ${g}H${size}`} />
            ))}
          </g>
        )}
        {shapes.map((sh) => (
          <path
            key={sh.d}
            d={sh.d}
            className={FILL[sh.kind]}
            strokeDasharray={sh.dashed ? `${1.4 * u} ${1.3 * u}` : undefined}
          />
        ))}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}

/* ───────────────────────────── icons ───────────────────────────── */

export const HomeIso = makeIcon("HomeIso", [
  ...extrude("xy", rect(5.2, 1.2, 6.4, 2.4), 5, 4.2), // chimney
  ...extrude("xy", rect(0, 0, 8, 6), 0, 5, { cap: false }),
  face("side", [8, 0, 5], [8, 6, 5], [8, 3, 8]),
  face("cap", [0, 6, 5], [8, 6, 5], [8, 3, 8], [0, 3, 8]),
  onFace(6, [[4.8, 0], [4.8, 3], [6.6, 3], [6.6, 0]]),
  onFace(6, rect(1.2, 2, 3, 3.6), { closed: true }),
]);

export const MarketplaceIso = makeIcon("MarketplaceIso", [
  ...extrude("xy", rect(0, 0, 8, 5), 0, 5),
  face("cap", [0, 5, 5], [8, 5, 5], [8, 7, 3.6], [0, 7, 3.6]),
  face("side", [0, 7, 3.6], [8, 7, 3.6], [8, 7, 3], [0, 7, 3]),
  ...[2, 4, 6].map((x) => line([[x, 5, 5], [x, 7, 3.6]])),
  onFace(5, [[5.2, 0], [5.2, 2.4], [6.8, 2.4], [6.8, 0]]),
  onFace(5, rect(1, 0.8, 3.8, 2.2), { closed: true }),
]);

const UP: V2 = [-Math.SQRT1_2, -Math.SQRT1_2];
const RIGHT: V2 = [Math.SQRT1_2, -Math.SQRT1_2];
const at = ([u, v]: V2, k: number): V2 => [u * k, v * k];

export const RunsIso = makeIcon("RunsIso", [
  onFloor(0, circle(0, 0, 6.2), { closed: true, dashed: true }),
  ...extrude("xy", circle(0, 0, 4.5), 0, 1.6, { smooth: true }),
  onFloor(1.6, [at(UP, 2.7), [0, 0], at(RIGHT, 1.9)]),
  ...[UP, RIGHT, at(UP, -1), at(RIGHT, -1)].map((d) => onFloor(1.6, [at(d, 3.5), at(d, 4)])),
]);

const arrow = (c: number, dir: 1 | -1): V2[] => {
  const pts: V2[] = [
    [0, c - 0.8],
    [5, c - 0.8],
    [5, c - 1.9],
    [8, c],
    [5, c + 1.9],
    [5, c + 0.8],
    [0, c + 0.8],
  ];
  return dir === 1 ? pts : pts.map(([u, v]) => [8 - u, v] as const);
};

export const TransactionsIso = makeIcon("TransactionsIso", [
  ...extrude("xy", arrow(0, 1), 0, 1.1),
  ...extrude("xy", arrow(5.2, -1), 0, 1.1),
]);

/** A small workflow graph: three steps in a row with a branch off the middle one. */
export const PipelineIso = makeIcon("PipelineIso", [
  ...extrude("xy", rect(0, 0, 2.6, 2.6), 0, 1.4),
  ...extrude("xy", rect(4.7, 0, 7.3, 2.6), 0, 1.4),
  ...extrude("xy", rect(4.7, 4.6, 7.3, 7.2), 0, 1.4),
  ...extrude("xy", rect(9.4, 0, 12, 2.6), 0, 1.4),
  onFloor(1.4, [[2.6, 1.3], [4.7, 1.3]]),
  onFloor(1.4, [[7.3, 1.3], [9.4, 1.3]]),
  onFloor(1.4, [[6, 2.6], [6, 4.6]]),
]);

export const MoreIso = makeIcon("MoreIso", [
  ...extrude("xy", rect(0, 0, 7, 7), 0, 0.9, { dashed: true }),
  ...extrude("xy", rect(0, 0, 7, 7), 2.4, 0.9),
  ...extrude("xy", rect(0, 0, 7, 7), 4.8, 0.9),
]);

const bubbles = (): Prim[] => [
  ...extrude("xz", rounded(3.5, 3.5, 11, 9.5, 1.6), 0, 1, { smooth: true }),
  ...extrude("xz", rounded(0, 0, 8, 6, 1.6, true), 3, 1, { smooth: true }),
];

export const ChatsIso = makeIcon("ChatsIso", [
  ...bubbles(),
  onFace(4, [[1.8, 4], [6.2, 4]]),
  onFace(4, [[1.8, 2.3], [4.6, 2.3]]),
]);

export const WalletIso = makeIcon("WalletIso", [
  ...extrude("xz", rect(1.2, 3.5, 6.4, 7.4), 0.8, 0.3),
  ...extrude("xy", rect(0, 0, 8, 3), 0, 5.5),
  onFace(3, [[0, 3.4], [8, 3.4]]),
  ...extrude("xz", rect(5.4, 2.6, 7.6, 4.2), 3, 0.5),
]);

export const CreatorIso = makeIcon("CreatorIso", [
  ...extrude("xz", rounded(0, 0, 10, 7.5, 0.9), 0, 1.2, { smooth: true }),
  onFace(1.2, [[0, 5.9], [10, 5.9]]),
  onFace(1.2, [[1.6, 4.4], [3, 3.4], [1.6, 2.4]]),
  onFace(1.2, [[3.9, 2.2], [6.2, 2.2]]),
]);

const shield: V2[] = [
  [4, -0.4],
  ...Array.from({ length: 6 }, (_, i) => {
    const t = (i + 1) / 6;
    return [4 + 4 * Math.sin((t * Math.PI) / 2), -0.4 + 4.4 * t * t] as const;
  }),
  [8, 7],
  [4, 8.3],
  [0, 7],
  ...Array.from({ length: 6 }, (_, i) => {
    const t = 1 - i / 6;
    return [4 - 4 * Math.sin((t * Math.PI) / 2), -0.4 + 4.4 * t * t] as const;
  }),
];

export const ApprovalsIso = makeIcon("ApprovalsIso", [
  ...extrude("xz", shield, 0, 1.2, { smooth: true }),
  onFace(1.2, [[2.3, 4.1], [3.6, 2.6], [5.9, 5.4]]),
]);

/* ── creator sidebar ── */

export const OverviewIso = makeIcon("OverviewIso", [
  ...extrude("xy", rect(0, 0, 8, 8), 0, 1.6),
  onFloor(1.6, [[4, 0], [4, 8]]),
  onFloor(1.6, [[0, 4], [8, 4]]),
]);

export const CredentialsIso = makeIcon("CredentialsIso", [
  ...extrude("xz", rect(5, 1.9, 11, 3.5), 0, 1.4),
  ...extrude("xz", rect(8.6, 0.2, 10, 1.9), 0, 1.4),
  ...extrude("xz", circle(3, 2.7, 3.2, 28), 0, 1.4, { smooth: true }),
  onFace(1.4, circle(3, 2.7, 1.1, 16), { closed: true }),
]);

export const LaunchIso = makeIcon("LaunchIso", [
  ...extrude("xz", [[2.6, 0], [2.6, 5], [0, 5], [4.5, 10], [9, 5], [6.4, 5], [6.4, 0]], 0, 1.6),
]);

export const AnalyticsIso = makeIcon("AnalyticsIso", [
  ...extrude("xz", rect(0, 0, 2.6, 4), 0, 1.6),
  ...extrude("xz", rect(4, 0, 6.6, 7), 0, 1.6),
  ...extrude("xz", rect(8, 0, 10.6, 10), 0, 1.6),
]);

export const RevenueIso = makeIcon("RevenueIso", [
  ...extrude("xy", circle(0, 0, 4.4, 40), 0, 1.8, { smooth: true }),
  ...extrude("xy", circle(0, 0, 4.4, 40), 2.8, 1.8, { smooth: true }),
  ...extrude("xy", circle(0, 0, 4.4, 40), 5.6, 1.8, { smooth: true }),
]);

/* ── agent-type illustrations (register dialog, 64px grid, thin strokes) ── */

export const SdkIso = makeIcon(
  "SdkIso",
  [
    ...extrude("xy", rect(0, 0, 14, 6), 0, 0.8),
    ...extrude("xz", rounded(0, 0.8, 13, 10.4, 0.9), 1, 0.9, { smooth: true }),
    onFace(1.9, [[0, 8.6], [13, 8.6]]),
    ...[1.3, 2.7, 4.1].map((u) => onFace(1.9, circle(u, 9.5, 0.3, 8), { closed: true })),
    onFace(1.9, [[4.4, 6.4], [2.6, 4.6], [4.4, 2.8]]),
    onFace(1.9, [[8.6, 6.4], [10.4, 4.6], [8.6, 2.8]]),
    onFace(1.9, [[7.3, 6.8], [5.7, 2.4]]),
  ],
  64,
  4,
);

export const NoCodeIso = makeIcon(
  "NoCodeIso",
  [
    ...extrude("xy", rounded(0, 3, 4.4, 7.4, 0.8), 0, 1.2),
    ...extrude("xy", rounded(8.4, 0, 12.8, 4.4, 0.8), 0, 1.2),
    ...extrude("xy", rounded(8.4, 6, 12.8, 10.4, 0.8), 0, 1.2),
    onFloor(1.2, [[4.4, 5.2], [6.4, 5.2], [6.4, 2.2], [8.4, 2.2]]),
    onFloor(1.2, [[6.4, 5.2], [6.4, 8.2], [8.4, 8.2]]),
    onFloor(1.2, circle(2.2, 5.2, 0.8, 12), { closed: true }),
    onFloor(1.2, circle(10.6, 2.2, 0.8, 12), { closed: true }),
    onFloor(1.2, circle(10.6, 8.2, 0.8, 12), { closed: true }),
  ],
  64,
  4,
);

export const OpenSourceIso = makeIcon(
  "OpenSourceIso",
  [
    ...extrude("xy", rect(3, 0, 10, 4), 0, 0.8),
    ...extrude("xz", rect(5.4, 1.4, 7.6, 3.6), 0.8, 0.9),
    ...extrude("xz", rounded(0, 3.6, 13, 11.2, 0.9), 1, 0.9, { smooth: true }),
    onFace(1.9, circle(4.4, 5.4, 0.75, 12), { closed: true }),
    onFace(1.9, circle(4.4, 9.2, 0.75, 12), { closed: true }),
    onFace(1.9, circle(8.6, 8, 0.75, 12), { closed: true }),
    onFace(1.9, [[4.4, 6.15], [4.4, 8.45]]),
    onFace(1.9, [[8.6, 7.25], [8.6, 6.6], [4.4, 6.6]]),
  ],
  64,
  4,
);

/** Large empty-state illustration for "no chats". */
export const EmptyChatsIso = makeIcon(
  "EmptyChatsIso",
  [
    onFloor(-2.4, circle(5.5, 2, 9.5, 64), { closed: true, dashed: true }),
    onFloor(-2.4, circle(5.5, 2, 6.5, 48), { closed: true, dashed: true }),
    ...bubbles(),
    ...[2, 4, 6].map((u) => onFace(4, circle(u, 3, 0.45, 12), { closed: true })),
    line([[12.5, 2, 11], [12.5, 2, 13]]),
    line([[11.6, 2, 12], [13.4, 2, 12]]),
  ],
  64,
  4,
);
