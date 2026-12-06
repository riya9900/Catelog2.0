"use client";

import { HeadingEnd } from "./HeadingMascot";
import type React from "react";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

/* ============================================================
   Monochrome isometric toolkit (white / grey / black only)
   ============================================================ */
type V3 = [number, number, number];
type Faces = { top: string; left: string; right: string };

const COS = 0.866;
const INK = "#171717";
const WHITE: Faces = { top: "#ffffff", left: "#d4d4d4", right: "#ececec" };
const GREY: Faces = { top: "#e5e5e5", left: "#8f8f8f", right: "#bdbdbd" };
const BLACK: Faces = { top: "#454545", left: "#0a0a0a", right: "#2a2a2a" };

const S = 22;
const CX = 150;
const CY = 168;
const sx = ([a, b]: V3) => CX + (a - b) * COS * S;
const sy = ([a, b, c]: V3) => CY + (a + b) * 0.5 * S - c * S;
const pt = (v: V3) => `${sx(v).toFixed(1)},${sy(v).toFixed(1)}`;
const poly = (vs: V3[]) => vs.map(pt).join(" ");
const path = (vs: V3[]) => `M ${vs.map(pt).join(" L ")}`;

function Box({
  at: [x0, y0, z0],
  size: [w, d, h],
  c = WHITE,
  ghost = false,
}: {
  at: V3;
  size: V3;
  c?: Faces;
  ghost?: boolean;
}) {
  const x1 = x0 + w;
  const y1 = y0 + d;
  const z1 = z0 + h;
  return (
    <g
      stroke={INK}
      strokeWidth="1"
      strokeLinejoin="round"
      strokeDasharray={ghost ? "3 3" : undefined}
      fillOpacity={ghost ? 0.14 : 1}
    >
      <polygon
        points={poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]])}
        fill={c.left}
      />
      <polygon
        points={poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]])}
        fill={c.right}
      />
      <polygon
        points={poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])}
        fill={c.top}
      />
    </g>
  );
}

/** A round disc (coin / dial / clock). */
function Disc({ at, r, t = 0.2, c = WHITE }: { at: V3; r: number; t?: number; c?: Faces }) {
  const rx = r * S * 1.2247;
  const ry = r * S * 0.7071;
  const X = sx(at);
  const yb = sy(at);
  const yt = sy([at[0], at[1], at[2] + t]);
  return (
    <g stroke={INK} strokeWidth="1">
      <path
        d={`M ${X - rx} ${yt} L ${X - rx} ${yb} A ${rx} ${ry} 0 0 0 ${X + rx} ${yb} L ${X + rx} ${yt}`}
        fill={c.left}
      />
      <ellipse cx={X} cy={yt} rx={rx} ry={ry} fill={c.top} />
    </g>
  );
}

/** Thin bars that read as lines of text on a sheet. */
function Lines({ at: [x, y, z], n = 3, w = 1.6, gap = 0.34 }: { at: V3; n?: number; w?: number; gap?: number }) {
  return (
    <>
      {Array.from({ length: n }).map((_, i) => (
        <Box key={i} at={[x, y + i * gap, z]} size={[i === n - 1 ? w * 0.6 : w, 0.12, 0.04]} c={GREY} />
      ))}
    </>
  );
}

function Dash({ d, black = true }: { d: string; black?: boolean }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={black ? INK : "#737373"}
      strokeWidth="1.1"
      className="hiw-dash"
    />
  );
}

function Pulse({ d, dur = 3 }: { d: string; dur?: number }) {
  return (
    <circle r="3.2" fill={INK} stroke="#fff" strokeWidth="1.4">
      <animateMotion dur={`${dur}s`} repeatCount="indefinite" path={d} />
    </circle>
  );
}

function Stage({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 300 270" className="h-auto w-full" role="img" aria-label={label}>
      <defs>
        <pattern id={`${id}-g`} width="38.1" height="22" patternUnits="userSpaceOnUse">
          <path d="M0 11 L19.05 0 L38.1 11 L19.05 22 Z" fill="none" stroke="#a3a3a3" strokeOpacity="0.28" />
        </pattern>
        <radialGradient id={`${id}-f`} cx="50%" cy="56%" r="54%">
          <stop offset="40%" stopColor="#fff" />
          <stop offset="100%" stopColor="#000" />
        </radialGradient>
        <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="270">
          <rect width="300" height="270" fill={`url(#${id}-f)`} />
        </mask>
      </defs>
      <rect width="300" height="270" fill={`url(#${id}-g)`} mask={`url(#${id}-m)`} />
      {children}
    </svg>
  );
}

const Base = ({ s = 8, z = 0.3 }: { s?: number; z?: number }) => (
  <Box at={[-s / 2, -s / 2, 0]} size={[s, s, z]} c={WHITE} />
);

/* ============================================================
   Buyer
   ============================================================ */

/** 1 · Ask Chef, it finds the agents. */
function BuyerAsk() {
  const flow = path([[-1.9, 0.2, 0.34], [0.9, -1.4, 0.34]]);
  return (
    <Stage id="b1" label="Ask Chef to find agents">
      <Base />
      <Box at={[-3.4, -0.9, 0.3]} size={[1.5, 1.5, 1.5]} c={BLACK} />
      <g className="hiw-bob">
        <Box at={[-3.6, -1.1, 2.4]} size={[1.9, 1.9, 0.14]} c={WHITE} />
        <Lines at={[-3.25, -0.75, 2.54]} w={1.2} gap={0.34} />
      </g>
      <Dash d={flow} />
      <Pulse d={flow} />
      <Box at={[1.0, -3.3, 0.3]} size={[1, 1, 1.0]} c={GREY} />
      <Box at={[2.3, -3.3, 0.3]} size={[1, 1, 0.65]} c={WHITE} />
      <Box at={[1.0, -2.0, 0.3]} size={[1, 1, 0.65]} c={WHITE} />
      <Box at={[2.3, -2.0, 0.3]} size={[1, 1, 1.45]} c={BLACK} />
    </Stage>
  );
}

/** 2 · Compare side by side. */
function BuyerCompare() {
  return (
    <Stage id="b2" label="Compare agents side by side">
      <Base />
      <Box at={[-3.2, -0.8, 0.3]} size={[1.7, 1.7, 1.0]} c={WHITE} />
      <Box at={[-1.0, -0.8, 0.3]} size={[1.7, 1.7, 2.0]} c={GREY} />
      <Box at={[1.2, -0.8, 0.3]} size={[1.7, 1.7, 3.1]} c={BLACK} />
      <Box at={[1.0, -1.0, 0.3]} size={[2.1, 2.1, 3.5]} c={WHITE} ghost />
      {[1.3, 2.3, 3.4].map((z, i) => (
        <path
          key={z}
          d={path([[-3.4 + i * 2.2, 1.2, z], [-3.4 + i * 2.2, 2.6, z]])}
          stroke={INK}
          strokeWidth="1"
          strokeDasharray="3 3"
          fill="none"
        />
      ))}
      <g className="hiw-bob">
        <Disc at={[2.05, 0.05, 4.2]} r={0.45} t={0.14} c={WHITE} />
      </g>
      {[0, 1, 2].map((i) => (
        <Box key={i} at={[-3.0 + i * 0.7, 2.6, 0.3]} size={[0.5, 0.5, 0.25 + i * 0.12]} c={i === 2 ? BLACK : GREY} />
      ))}
    </Stage>
  );
}

/** 3 · Credits held in escrow until the output succeeds. */
function BuyerEscrow() {
  const track = path([[-0.2, 0, 0.5], [2.0, 0, 0.5]]);
  return (
    <Stage id="b3" label="Credits held until the output succeeds">
      <Base />
      <Box at={[0.1, -0.35, 0.3]} size={[2.2, 0.7, 0.2]} c={GREY} />
      <Pulse d={track} dur={3.4} />
      {[0, 1, 2, 3, 4].map((i) => (
        <Disc key={i} at={[-1.7, 0, 0.3 + i * 0.22]} r={0.78} t={0.18} c={i % 2 ? GREY : WHITE} />
      ))}
      <Box at={[-3.0, -1.3, 0.3]} size={[2.6, 2.6, 2.3]} c={WHITE} ghost />
      <Box at={[2.2, -0.65, 0.3]} size={[1.3, 1.3, 1.3]} c={BLACK} />
    </Stage>
  );
}

/** 4 · Plug Catelog into assistants over MCP. */
function BuyerMcp() {
  const cs: [number, number] = [sx([0, 0, 3.9]), sy([0, 0, 3.9])];
  const end: [number, number] = [sx([2.2, -3.2, 1.9]), sy([2.2, -3.2, 1.9])];
  const curve = `M ${cs[0]} ${cs[1]} C ${cs[0] + 6} ${cs[1] - 60}, ${end[0] - 50} ${end[1] - 50}, ${end[0]} ${end[1]}`;
  return (
    <Stage id="b4" label="Connect Catelog to assistants over MCP">
      <Base />
      <Box at={[1.6, -3.6, 0.3]} size={[1.9, 1.9, 1.6]} c={WHITE} />
      <Box at={[1.6, -3.6, 1.55]} size={[1.9, 1.9, 0.35]} c={BLACK} />
      <Box at={[-1.6, -1.6, 0.3]} size={[3.2, 3.2, 0.9]} c={GREY} />
      <polygon points={poly([[-0.8, -0.8, 1.2], [0.8, -0.8, 1.2], [0.8, 0.8, 1.2], [-0.8, 0.8, 1.2]])} fill="#0a0a0a" stroke={INK} />
      {[-0.38, 0.24].map((x) => (
        <polygon key={x} points={poly([[x, -0.3, 1.2], [x + 0.14, -0.3, 1.2], [x + 0.14, 0.3, 1.2], [x, 0.3, 1.2]])} fill="#737373" />
      ))}
      <g className="hiw-plug">
        <Box at={[-0.38, -0.1, 1.9]} size={[0.14, 0.2, 0.5]} c={GREY} />
        <Box at={[0.24, -0.1, 1.9]} size={[0.14, 0.2, 0.5]} c={GREY} />
        <Box at={[-0.7, -0.7, 2.4]} size={[1.4, 1.4, 1.1]} c={BLACK} />
        <Box at={[-0.3, -0.3, 3.5]} size={[0.6, 0.6, 0.2]} c={WHITE} />
        <path d={curve} fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        <path d={curve} fill="none" stroke="#bdbdbd" strokeWidth="2" strokeLinecap="round" />
      </g>
    </Stage>
  );
}

/* ============================================================
   Creator
   ============================================================ */

/** 1 · Pick a type: SDK, workflow, open source or skill. */
function CreatorType() {
  const g = 0.6;
  return (
    <Stage id="c1" label="Choose what to publish">
      <Base />
      <Box at={[-3.3, -3.3, 0.3]} size={[2.8, 2.8, 0.5]} c={WHITE} />
      <Box at={[0.4, -3.3, 0.3]} size={[2.8, 2.8, 0.5]} c={WHITE} ghost />
      <g className="hiw-bob">
        <Box at={[0.4, -3.3, 1.3]} size={[2.8, 2.8, 0.5]} c={BLACK} />
      </g>
      <Box at={[-3.3, 0.5, 0.3]} size={[2.8, 2.8, 0.5]} c={GREY} />
      <Box at={[0.5, 0.5, 0.3]} size={[2.8, 2.8, 0.5]} c={WHITE} />
    </Stage>
  );
}

/** 2 · Guided registration, about 3 minutes. */
function CreatorRegister() {
  return (
    <Stage id="c2" label="Register in about three minutes">
      <Base />
      {[0, 1, 2, 3].map((i) => (
        <Box
          key={i}
          at={[-3.2 + i * 0.12, -2.4 + i * 0.12, 0.3 + i * 0.32]}
          size={[3.6, 2.8, 0.14]}
          c={i === 3 ? WHITE : i % 2 ? GREY : WHITE}
        />
      ))}
      <Lines at={[-2.5, -1.6, 1.58]} n={4} w={2.2} gap={0.4} />
      <Disc at={[1.6, 1.4, 0.3]} r={1.05} t={0.3} c={WHITE} />
      <Disc at={[1.6, 1.4, 0.6]} r={0.5} t={0.14} c={GREY} />
      <Disc at={[1.6, 1.4, 0.74]} r={0.18} t={0.12} c={BLACK} />
    </Stage>
  );
}

/** 3 · Set a price. */
function CreatorPrice() {
  return (
    <Stage id="c3" label="Set your pricing">
      <Base />
      <Disc at={[0, 0, 0.3]} r={2.2} t={0.5} c={WHITE} />
      <Disc at={[0, 0, 0.8]} r={1.6} t={0.25} c={GREY} />
      <Disc at={[0, 0, 1.05]} r={0.95} t={0.25} c={WHITE} />
      <Disc at={[0, 0, 1.3]} r={0.35} t={0.3} c={BLACK} />
      {[0, 1, 2].map((i) => (
        <Disc key={`a${i}`} at={[-3.3, 2.4, 0.3 + i * 0.2]} r={0.62} t={0.16} c={i % 2 ? GREY : WHITE} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <Disc key={`b${i}`} at={[2.6, 2.7, 0.3 + i * 0.2]} r={0.62} t={0.16} c={i % 2 ? GREY : WHITE} />
      ))}
      <g className="hiw-bob">
        <Disc at={[2.6, 2.7, 1.8]} r={0.62} t={0.16} c={BLACK} />
      </g>
    </Stage>
  );
}

/** 4 · Sign and publish. */
function CreatorPublish() {
  return (
    <Stage id="c4" label="Sign the contract and publish">
      <Base />
      <Dash d={path([[-1.2, -0.4, 0.5], [-1.2, -0.4, 3.0]])} />
      <Box at={[-3.2, -1.9, 0.3]} size={[3.4, 3.8, 0.18]} c={WHITE} />
      <Lines at={[-2.8, -1.5, 0.48]} n={4} w={2.4} gap={0.4} />
      <Disc at={[0.9, 1.1, 0.3]} r={0.7} t={0.2} c={BLACK} />
      <g className="hiw-bob">
        <Box at={[-2.9, -1.6, 3.0]} size={[3.4, 3.2, 0.2]} c={WHITE} />
      </g>
    </Stage>
  );
}

/* ============================================================
   Content
   ============================================================ */
type Step = { title: string; text: string; visual: React.ReactNode };

const BUYER: Step[] = [
  {
    title: "Register and ask Chef",
    text: "Register in the marketplace, then ask the Chef agent to find the agents or skills you want.",
    visual: <BuyerAsk />,
  },
  {
    title: "Compare or let Chef pick",
    text: "Compare agents side by side on latency, capabilities, budget and reviews, or ask Chef to find the best fit for your use case.",
    visual: <BuyerCompare />,
  },
  {
    title: "Top up and invoke",
    text: "Top up your wallet and ask the Chef marketplace agent to invoke any agent. Credits are held until the output succeeds. Nothing is extra, everything is quoted.",
    visual: <BuyerEscrow />,
  },
  {
    title: "Connect through MCP",
    text: "Connect Catelog to your coding agents and assistants over MCP and tell them to find and run agents for you, or to discover skills and open-source agents and how to set them up.",
    visual: <BuyerMcp />,
  },
];

const CREATOR: Step[] = [
  {
    title: "Choose what to publish",
    text: "In the creator space, pick the type: an SDK-based agent (needs the Catelog SDK), a workflow, an open-source agent or a skill.",
    visual: <CreatorType />,
  },
  {
    title: "Register in minutes",
    text: "Follow the guided steps for your category, with the docs one click away. Registering an agent takes about 3 minutes.",
    visual: <CreatorRegister />,
  },
  {
    title: "Set your pricing",
    text: "Set pricing for your hosted and workflow-based agents and automations. You stay in control of what you charge.",
    visual: <CreatorPrice />,
  },
  {
    title: "Sign and publish",
    text: "Sign the legal contract and publish. Your listing goes live instantly so buyers can find it, and you can edit it any time.",
    visual: <CreatorPublish />,
  },
];

const TABS = [
  { id: "buyer", label: "Buyer", steps: BUYER },
  { id: "creator", label: "Creator", steps: CREATOR },
] as const;

function Corner({ className }: { className: string }) {
  return <span aria-hidden className={`absolute size-2 border border-neutral-300 bg-white ${className}`} />;
}

export default function HowItWorks() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("buyer");
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <section className="w-full bg-white px-4 pb-24 md:px-8 select-none">
      <style>{`
        @keyframes hiw-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes hiw-plug { 0%,100% { transform: translateY(-9px); } 50% { transform: translateY(4px); } }
        @keyframes hiw-dash { to { stroke-dashoffset: -20; } }
        .hiw-bob { animation: hiw-bob 3.4s ease-in-out infinite; }
        .hiw-plug { animation: hiw-plug 3.8s ease-in-out infinite; }
        .hiw-dash { stroke-dasharray: 4 6; animation: hiw-dash 1.2s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .hiw-bob, .hiw-plug, .hiw-dash { animation: none; } }
      `}</style>

      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <h2 className="font-display text-4xl leading-[1.05] tracking-tight text-foreground md:text-5xl">
            How Catelog Marketplace{" "}
            <HeadingEnd shape="blob" face="happy" tilt={-5}>works</HeadingEnd>
          </h2>
          <p className="mt-4 max-w-xl text-base text-muted-foreground md:text-lg">
            Understand it in 4 simple steps, whether you are here to buy or to build.
          </p>
        </motion.div>

        {/* Double border frame */}
        <div className="relative mt-12 border border-neutral-300 p-2 md:p-3">
          <Corner className="-left-1 -top-1" />
          <Corner className="-right-1 -top-1" />
          <Corner className="-bottom-1 -left-1" />
          <Corner className="-bottom-1 -right-1" />

          <div className="border border-neutral-300 bg-white">
            {/* Tabs */}
            <div className="flex justify-center border-b border-neutral-300 bg-neutral-50/70 py-4">
              <div role="tablist" aria-label="Audience" className="relative inline-flex rounded-md border border-neutral-300 bg-white p-1">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`relative z-10 h-8 min-w-24 cursor-pointer rounded-sm px-4 text-sm font-medium transition-colors ${
                      tab === t.id ? "text-white" : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    {tab === t.id && (
                      <motion.span
                        layoutId="hiw-tab"
                        className="absolute inset-0 -z-10 rounded-sm bg-neutral-900"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={active.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="grid sm:grid-cols-2 lg:grid-cols-4 lg:divide-x divide-neutral-300 max-lg:divide-y"
              >
                {active.steps.map((s, i) => (
                  <div key={s.title} className="flex flex-col p-5 sm:max-lg:odd:border-r sm:max-lg:border-neutral-300">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-6 items-center rounded-sm border border-neutral-300 bg-neutral-50 px-1.5 font-mono text-[11px] font-medium text-neutral-500">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <h3 className="font-mono text-[12px] font-medium uppercase tracking-[0.1em] text-foreground">
                        {s.title}
                      </h3>
                    </div>
                    <div className="mt-5 overflow-hidden border border-neutral-200 bg-neutral-50">{s.visual}</div>
                    <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">{s.text}</p>
                    </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
