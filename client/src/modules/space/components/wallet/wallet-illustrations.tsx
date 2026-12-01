"use client";

import { useId } from "react";

/**
 * Isometric line illustrations for the wallet balance cards.
 * Built from real 3D points projected to 30° isometric, drawn with thin dark strokes,
 * white faces, one hatched side and a soft lavender accent.
 */

type P3 = [number, number, number];
const COS = Math.cos(Math.PI / 6);

function projector(ox: number, oy: number) {
  return ([x, y, z]: P3) =>
    `${(ox + (x - y) * COS).toFixed(2)},${(oy + (x + y) * 0.5 - z).toFixed(2)}`;
}
type Proj = ReturnType<typeof projector>;

const pts = (p: Proj, list: P3[]) => list.map(p).join(" ");

const WHITE = "fill-white dark:fill-neutral-950";
const ACCENT = "fill-[#e2e4fb] dark:fill-indigo-400/30";

function useHatch() {
  const id = `hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const def = (
    <defs>
      <pattern
        id={id}
        patternUnits="userSpaceOnUse"
        width="2.6"
        height="2.6"
        patternTransform="rotate(60)"
      >
        <line
          x1="0"
          y1="0"
          x2="0"
          y2="2.6"
          stroke="currentColor"
          strokeWidth="0.55"
        />
      </pattern>
    </defs>
  );
  return { id, def };
}

/** Axis-aligned box: top, left-front (y max) and hatched right (x max) faces. */
function Box({
  p,
  at,
  size,
  hatch,
  top = WHITE,
  front = WHITE,
}: {
  p: Proj;
  at: P3;
  size: P3;
  hatch: string;
  top?: string;
  front?: string;
}) {
  const [x0, y0, z0] = at;
  const [x1, y1, z1] = [x0 + size[0], y0 + size[1], z0 + size[2]];
  const side = pts(p, [
    [x1, y0, z0],
    [x1, y1, z0],
    [x1, y1, z1],
    [x1, y0, z1],
  ]);
  return (
    <g>
      <polygon
        className={top}
        points={pts(p, [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ])}
      />
      <polygon
        className={front}
        points={pts(p, [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ])}
      />
      <polygon className={WHITE} points={side} />
      <polygon fill={`url(#${hatch})`} stroke="none" points={side} />
      <polygon fill="none" points={side} />
    </g>
  );
}

function circleXY(
  cx: number,
  cy: number,
  z: number,
  r: number,
  from = 0,
  to = 360,
  step = 10,
): P3[] {
  const out: P3[] = [];
  const dir = to >= from ? 1 : -1;
  for (let a = from; dir > 0 ? a <= to : a >= to; a += step * dir) {
    const t = (a * Math.PI) / 180;
    out.push([cx + r * Math.cos(t), cy + r * Math.sin(t), z]);
  }
  return out;
}

function circleXZ(cx: number, y: number, cz: number, r: number): P3[] {
  const out: P3[] = [];
  for (let a = 0; a < 360; a += 10) {
    const t = (a * Math.PI) / 180;
    out.push([cx + r * Math.cos(t), y, cz + r * Math.sin(t)]);
  }
  return out;
}

/** A coin lying flat: body (front half) + top face with an inner ring. */
function Coin({
  p,
  cx,
  cy,
  z,
  r,
  h,
  hatch,
}: {
  p: Proj;
  cx: number;
  cy: number;
  z: number;
  r: number;
  h: number;
  hatch: string;
}) {
  const body = [
    ...circleXY(cx, cy, z, r, -45, 135),
    ...circleXY(cx, cy, z + h, r, 135, -45),
  ];
  return (
    <g>
      <polygon className={WHITE} points={pts(p, body)} />
      <polygon fill={`url(#${hatch})`} stroke="none" points={pts(p, body)} />
      <polygon fill="none" points={pts(p, body)} />
      <polygon className={WHITE} points={pts(p, circleXY(cx, cy, z + h, r))} />
      <polygon
        className={ACCENT}
        points={pts(p, circleXY(cx, cy, z + h, r * 0.6))}
      />
    </g>
  );
}

function Frame({
  viewBox,
  children,
  def,
}: {
  viewBox: string;
  children: React.ReactNode;
  def: React.ReactNode;
}) {
  return (
    <svg
      viewBox={viewBox}
      aria-hidden="true"
      className="h-auto w-full text-neutral-800 dark:text-neutral-300"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.9"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {def}
      {children}
    </svg>
  );
}

/** Total balance: a standing wallet with a card tucked in, and a coin stack. */
export function WalletIllustration() {
  const { id, def } = useHatch();
  const p = projector(34, 50);
  return (
    <Frame viewBox="0 0 120 100" def={def}>
      <Box p={p} at={[0, 0, 0]} size={[46, 12, 32]} hatch={id} />
      {/* card poking out of the top */}
      <Box p={p} at={[6, 4, 32]} size={[32, 3, 9]} hatch={id} front={ACCENT} />
      <polyline
        points={pts(p, [
          [6, 7, 37],
          [38, 7, 37],
        ])}
      />
      {/* stitching */}
      <polygon
        strokeDasharray="1.6 1.8"
        strokeWidth="0.6"
        points={pts(p, [
          [3, 12, 3],
          [43, 12, 3],
          [43, 12, 29],
          [3, 12, 29],
        ])}
      />
      {/* clasp */}
      <polygon
        className={ACCENT}
        points={pts(p, [
          [30, 12, 12],
          [46, 12, 12],
          [46, 12, 22],
          [30, 12, 22],
        ])}
      />
      <polygon className={WHITE} points={pts(p, circleXZ(39, 12, 17, 2))} />
      {/* coins */}
      <Coin p={p} cx={60} cy={8} z={0} r={9} h={3.4} hatch={id} />
      <Coin p={p} cx={60} cy={8} z={3.4} r={9} h={3.4} hatch={id} />
      <Coin p={p} cx={60} cy={8} z={6.8} r={9} h={3.4} hatch={id} />
      {/* sparkle */}
      <path d="M101 14v6M98 17h6M108 27v3M106.5 28.5h3" strokeWidth="0.8" />
    </Frame>
  );
}

function Note({
  p,
  at,
  hatch,
  detail,
}: {
  p: Proj;
  at: P3;
  hatch: string;
  detail?: boolean;
}) {
  const [x, y, z] = at;
  const t = z + 1.8;
  return (
    <g>
      <Box p={p} at={at} size={[44, 24, 1.8]} hatch={hatch} />
      {detail && (
        <>
          <polygon
            strokeWidth="0.6"
            points={pts(p, [
              [x + 3, y + 3, t],
              [x + 41, y + 3, t],
              [x + 41, y + 21, t],
              [x + 3, y + 21, t],
            ])}
          />
          <polygon
            className={ACCENT}
            points={pts(p, circleXY(x + 22, y + 12, t, 6))}
          />
        </>
      )}
    </g>
  );
}

/** Available to withdraw: a stack of notes with one lifting off, and an arrow out. */
export function WithdrawIllustration() {
  const { id, def } = useHatch();
  const p = projector(36, 50);
  return (
    <Frame viewBox="0 0 120 100" def={def}>
      <Note p={p} at={[0, 0, 0]} hatch={id} />
      <Note p={p} at={[0, 0, 2.4]} hatch={id} />
      <Note p={p} at={[0, 0, 4.8]} hatch={id} detail />
      {/* motion trails */}
      <g strokeDasharray="1.6 1.8" strokeWidth="0.6">
        <polyline
          points={pts(p, [
            [10, 14, 9],
            [10, 14, 24],
          ])}
        />
        <polyline
          points={pts(p, [
            [54, 14, 9],
            [54, 14, 24],
          ])}
        />
      </g>
      <Note p={p} at={[10, -10, 26]} hatch={id} detail />
      {/* arrow out */}
      <path d="M93 44 C100 40 104 33 106 24" strokeWidth="0.9" />
      <path d="M101.5 26.5 L106.3 23.2 L107.6 28.9" strokeWidth="0.9" />
    </Frame>
  );
}

/** On hold: a small safe with a dial, coins resting on top. */
export function HoldIllustration() {
  const { id, def } = useHatch();
  const p = projector(48, 56);
  return (
    <Frame viewBox="0 0 110 100" def={def}>
      <Box p={p} at={[0, 0, 0]} size={[38, 32, 34]} hatch={id} />
      {/* door */}
      <polygon
        className={ACCENT}
        points={pts(p, [
          [4, 32, 4],
          [34, 32, 4],
          [34, 32, 30],
          [4, 32, 30],
        ])}
      />
      <polygon
        strokeWidth="0.6"
        points={pts(p, [
          [6.5, 32, 6.5],
          [31.5, 32, 6.5],
          [31.5, 32, 27.5],
          [6.5, 32, 27.5],
        ])}
      />
      <polygon className={WHITE} points={pts(p, circleXZ(17, 32, 17, 6.5))} />
      <polygon className={WHITE} points={pts(p, circleXZ(17, 32, 17, 2.2))} />
      <polyline
        points={pts(p, [
          [17, 32, 21.5],
          [17, 32, 23.5],
        ])}
      />
      <polyline
        points={pts(p, [
          [27, 32, 13],
          [27, 32, 21],
        ])}
        strokeWidth="1.4"
      />
      {/* coins on top */}
      <Coin p={p} cx={13} cy={11} z={34} r={7} h={2.8} hatch={id} />
      <Coin p={p} cx={13} cy={11} z={36.8} r={7} h={2.8} hatch={id} />
      <Coin p={p} cx={27} cy={20} z={34} r={7} h={2.8} hatch={id} />
    </Frame>
  );
}
