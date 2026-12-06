"use client";

import React, { useId } from "react";

/**
 * Mascot logos. A mascot is stored in `agent.logoUrl` as a tiny string
 * `mascot:<shape>.<face>.<color>` (no image upload, no schema change), and rendered as animated SVG.
 */

export const MASCOT_PREFIX = "mascot:";

export type ShapeId = "blob" | "cloud" | "star" | "heart" | "diamond" | "shield" | "drop" | "hex";
export type FaceId =
  | "happy" | "dot" | "wide" | "joy" | "sleepy" | "wink"
  | "grumpy" | "curious" | "cool" | "shock" | "cute" | "spark";
export type ColorId =
  | "blue" | "teal" | "purple" | "pink" | "red" | "peach" | "cyan" | "lime" | "green" | "rainbow";

export type MascotConfig = { shape: ShapeId; face: FaceId; color: ColorId };

/* ───────────────────────── shapes ───────────────────────── */

function polygon(n: number, r: number, inner: number | null, rot: number, cx = 50, cy = 52) {
  const pts: string[] = [];
  const count = inner == null ? n : n * 2;
  for (let i = 0; i < count; i++) {
    const rad = inner == null ? r : i % 2 === 0 ? r : inner;
    const a = rot + (i * Math.PI * 2) / count;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
}

const SHAPES: Record<ShapeId, { label: string; d: string; round?: number; face: [number, number] }> = {
  blob: { label: "Blob", d: "M50 16 C74 16 86 30 86 52 C86 74 72 86 50 86 C28 86 14 74 14 52 C14 30 26 16 50 16 Z", face: [50, 53] },
  cloud: { label: "Cloud", d: "M30 80 C14 80 8 66 15 57 C9 45 20 34 33 38 C35 25 53 18 63 29 C74 24 88 34 84 49 C94 56 90 78 74 80 Z", face: [52, 57] },
  star: { label: "Star", d: polygon(5, 38, 19, -Math.PI / 2), round: 9, face: [50, 56] },
  heart: { label: "Heart", d: "M50 84 C18 63 12 44 22 31 C32 20 46 24 50 35 C54 24 68 20 78 31 C88 44 82 63 50 84 Z", face: [50, 50] },
  diamond: { label: "Diamond", d: "M50 14 L86 50 L50 86 L14 50 Z", round: 16, face: [50, 50] },
  shield: { label: "Shield", d: "M50 14 C60 21 74 22 84 22 C84 56 72 74 50 88 C28 74 16 56 16 22 C26 22 40 21 50 14 Z", face: [50, 48] },
  drop: { label: "Drop", d: "M50 12 C50 12 20 46 20 64 C20 80 33 88 50 88 C67 88 80 80 80 64 C80 46 50 12 50 12 Z", face: [50, 63] },
  hex: { label: "Gem", d: polygon(6, 34, null, Math.PI / 6), round: 14, face: [50, 52] },
};

export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];
export const shapeLabel = (id: ShapeId) => SHAPES[id].label;

/* ───────────────────────── colors ───────────────────────── */

type Palette = { label: string; light: string; base: string; edge: string; stops?: string[] };

const COLORS: Record<ColorId, Palette> = {
  blue: { label: "Blue", light: "#9dbcff", base: "#4a7cf7", edge: "#2c4fb8" },
  teal: { label: "Teal", light: "#8be6cb", base: "#2bb59a", edge: "#178069" },
  purple: { label: "Purple", light: "#bda6ff", base: "#7a4ff0", edge: "#4a2ba8" },
  pink: { label: "Pink", light: "#ffa8d6", base: "#ec4fa0", edge: "#a62a70" },
  red: { label: "Red", light: "#ffa79d", base: "#e5483f", edge: "#a52a24" },
  peach: { label: "Peach", light: "#f9cdb6", base: "#f0a07a", edge: "#c8602b" },
  cyan: { label: "Cyan", light: "#98e8f5", base: "#2bb5d4", edge: "#167a94" },
  lime: { label: "Lime", light: "#d9ef7e", base: "#9bc42a", edge: "#668a14" },
  green: { label: "Green", light: "#92e8a5", base: "#34b858", edge: "#1f7d38" },
  rainbow: { label: "Rainbow", light: "#ffb3e0", base: "#6aa0ff", edge: "#6b6bd6", stops: ["#ff9ad5", "#9d8cff", "#6ab8ff", "#6ee7c8", "#ffe27a"] },
};

export const COLOR_IDS = Object.keys(COLORS) as ColorId[];
export const colorLabel = (id: ColorId) => COLORS[id].label;
/** CSS background for a colour swatch button. */
export function swatchBackground(id: ColorId): string {
  const c = COLORS[id];
  if (c.stops) return `conic-gradient(from 200deg, ${[...c.stops, c.stops[0]].join(", ")})`;
  return `radial-gradient(circle at 32% 28%, ${c.light}, ${c.base} 70%)`;
}

/* ───────────────────────── faces ───────────────────────── */

const INK = "#15131c";
const E = 10.5; // half eye-spacing

type FaceDef = { label: string; blink: boolean; render: () => React.ReactNode };

const pill = (x: number, rx: number, ry: number) => <rect x={x - rx} y={-ry} width={rx * 2} height={ry * 2} rx={rx} fill={INK} />;
const brow = (x: number, y: number, rot: number, w = 9) => (
  <rect x={x - w / 2} y={y} width={w} height={2.2} rx={1.1} fill={INK} opacity={0.85} transform={`rotate(${rot} ${x} ${y + 1.1})`} />
);
const arc = (x: number, up: boolean, w = 5.5) => (
  <path d={up ? `M${x - w} 2 Q${x} -6 ${x + w} 2` : `M${x - w} -1 Q${x} 5 ${x + w} -1`} stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none" />
);
const smile = (w = 5, y = 11) => <path d={`M${-w} ${y} Q0 ${y + 6} ${w} ${y}`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" fill="none" />;

const FACES: Record<FaceId, FaceDef> = {
  happy: { label: "Happy", blink: true, render: () => <>{pill(-E, 3.4, 6)}{pill(E, 3.4, 6)}</> },
  dot: { label: "Dots", blink: true, render: () => <><circle cx={-E} r={4.2} fill={INK} /><circle cx={E} r={4.2} fill={INK} /></> },
  wide: {
    label: "Wide", blink: true,
    render: () => (
      <>
        <ellipse cx={-E} rx={5.2} ry={7} fill={INK} /><ellipse cx={E} rx={5.2} ry={7} fill={INK} />
        <circle cx={-E + 1.6} cy={-2.6} r={1.7} fill="#fff" /><circle cx={E + 1.6} cy={-2.6} r={1.7} fill="#fff" />
      </>
    ),
  },
  joy: { label: "Joy", blink: false, render: () => <>{arc(-E, true)}{arc(E, true)}</> },
  sleepy: {
    label: "Sleepy", blink: false,
    render: () => (
      <>
        <rect x={-E - 5} y={-1.2} width={10} height={2.8} rx={1.4} fill={INK} /><rect x={E - 5} y={-1.2} width={10} height={2.8} rx={1.4} fill={INK} />
      </>
    ),
  },
  wink: { label: "Wink", blink: false, render: () => <><circle cx={-E} r={4.2} fill={INK} className="mascot-blink" />{arc(E, true)}{smile(4, 11)}</> },
  grumpy: { label: "Grumpy", blink: true, render: () => <><circle cx={-E} r={3.8} fill={INK} /><circle cx={E} r={3.8} fill={INK} />{brow(-E, -11, 16)}{brow(E, -11, -16)}</> },
  curious: { label: "Curious", blink: true, render: () => <><circle cx={-E} r={4} fill={INK} /><circle cx={E} r={4} fill={INK} />{brow(-E, -12, -6)}{brow(E, -13.5, -18)}</> },
  cool: {
    label: "Cool", blink: false,
    render: () => (
      <>
        <rect x={-E - 7} y={-3.6} width={14} height={7.2} rx={3.6} fill={INK} /><rect x={E - 7} y={-3.6} width={14} height={7.2} rx={3.6} fill={INK} />
        <rect x={-E - 4.5} y={-2} width={4} height={1.6} rx={0.8} fill="#fff" opacity={0.35} /><rect x={E - 4.5} y={-2} width={4} height={1.6} rx={0.8} fill="#fff" opacity={0.35} />
      </>
    ),
  },
  shock: { label: "Shock", blink: true, render: () => <>{pill(-E, 3.6, 8)}{pill(E, 3.6, 8)}{brow(-E, -15, -8)}{brow(E, -15, 8)}</> },
  cute: {
    label: "Cute", blink: true,
    render: () => (
      <>
        <circle cx={-E} r={4.2} fill={INK} /><circle cx={E} r={4.2} fill={INK} />
        <ellipse cx={-E - 6} cy={7} rx={3.4} ry={2.2} fill="#ff6b9a" opacity={0.5} /><ellipse cx={E + 6} cy={7} rx={3.4} ry={2.2} fill="#ff6b9a" opacity={0.5} />
        {smile(3.5, 8)}
      </>
    ),
  },
  spark: {
    label: "Sparkle", blink: true,
    render: () => (
      <>
        <ellipse cx={-E} rx={4.6} ry={6.2} fill={INK} /><ellipse cx={E} rx={4.6} ry={6.2} fill={INK} />
        <circle cx={-E + 1.4} cy={-2} r={1.6} fill="#fff" /><circle cx={E + 1.4} cy={-2} r={1.6} fill="#fff" />
        <circle cx={-E - 1.2} cy={2.4} r={0.9} fill="#fff" /><circle cx={E - 1.2} cy={2.4} r={0.9} fill="#fff" />
      </>
    ),
  },
};

export const FACE_IDS = Object.keys(FACES) as FaceId[];
export const faceLabel = (id: FaceId) => FACES[id].label;

/* ───────────────────────── encode / decode ───────────────────────── */

export const DEFAULT_MASCOT: MascotConfig = { shape: "blob", face: "happy", color: "blue" };

export function isMascotUrl(url?: string | null): url is string {
  return !!url && url.startsWith(MASCOT_PREFIX);
}

export function encodeMascot(c: MascotConfig): string {
  return `${MASCOT_PREFIX}${c.shape}.${c.face}.${c.color}`;
}

export function parseMascot(url?: string | null): MascotConfig | null {
  if (!isMascotUrl(url)) return null;
  const [shape, face, color] = url.slice(MASCOT_PREFIX.length).split(".");
  if (!(shape in SHAPES) || !(face in FACES) || !(color in COLORS)) return null;
  return { shape: shape as ShapeId, face: face as FaceId, color: color as ColorId };
}

/** Deterministic starter mascot from a name, so a fresh agent opens the picker on something nice. */
export function mascotFromName(name: string): MascotConfig {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return {
    shape: SHAPE_IDS[h % SHAPE_IDS.length],
    face: FACE_IDS[(h >>> 3) % FACE_IDS.length],
    color: COLOR_IDS[(h >>> 6) % (COLOR_IDS.length - 1)],
  };
}

export function randomMascot(): MascotConfig {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  return { shape: pick(SHAPE_IDS), face: pick(FACE_IDS), color: pick(COLOR_IDS) };
}

/* ───────────────────────── component ───────────────────────── */

/**
 * `animated`: idle bob + blinking. `look`: eye/face offset in -1..1 (face follows the cursor).
 * `faceOnly`: just the face on a flat swatch of the colour (used by the face picker).
 */
export function Mascot({
  shape,
  face,
  color,
  animated = true,
  look,
  faceOnly = false,
  className = "size-full",
}: MascotConfig & {
  animated?: boolean;
  look?: { x: number; y: number } | null;
  faceOnly?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const s = SHAPES[shape];
  const p = COLORS[color];
  const f = FACES[face];
  const [fx, fy] = s.face;
  const lx = (look?.x ?? 0) * 3.2;
  const ly = (look?.y ?? 0) * 2.4;

  const body = (fill: string, extra?: React.SVGProps<SVGPathElement>) => (
    <path
      d={s.d}
      fill={fill}
      stroke={s.round ? fill : undefined}
      strokeWidth={s.round}
      strokeLinejoin="round"
      {...extra}
    />
  );

  const faceEl = (
    <g
      transform={`translate(${fx + lx} ${fy + ly})`}
      style={{ transition: "transform 160ms ease-out" }}
    >
      <g className={animated && f.blink ? "mascot-blink" : undefined}>{f.render()}</g>
    </g>
  );

  if (faceOnly) {
    return (
      <svg viewBox="0 0 100 100" className={className} aria-hidden>
        <g transform={`translate(${50 - fx} ${50 - fy}) scale(1.25)`} style={{ transformOrigin: "50px 50px" }}>
          {faceEl}
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden overflow="visible">
      <defs>
        <linearGradient id={`${uid}b`} x1="0.2" y1="0" x2="0.8" y2="1">
          {p.stops ? (
            p.stops.map((c, i) => <stop key={i} offset={i / (p.stops!.length - 1)} stopColor={c} />)
          ) : (
            <>
              <stop offset="0" stopColor={p.light} />
              <stop offset="1" stopColor={p.base} />
            </>
          )}
        </linearGradient>
        <radialGradient id={`${uid}h`} cx="0.3" cy="0.22" r="0.65">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="92" rx="26" ry="3.2" fill="#000" opacity="0.1" className={animated ? "mascot-shadow" : undefined} />
      <g className={animated ? "mascot-bob" : undefined}>
        {/* extruded edge, then the face of the shape, then a soft highlight */}
        <g transform="translate(2.6 3)">{body(p.edge)}</g>
        {body(`url(#${uid}b)`)}
        {body(`url(#${uid}h)`)}
        {faceEl}
      </g>
    </svg>
  );
}
