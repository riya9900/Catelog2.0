import React from "react";
import { Mascot, type MascotConfig } from "@/modules/space/components/mascot";

type Props = Partial<MascotConfig> & {
  /** Any CSS length; defaults to just under the cap height so it sits on the line. */
  size?: string;
  /** Tilt in degrees, for a playful, hand-placed feel. */
  tilt?: number;
  /** Soft coloured glow behind the mascot. */
  glow?: string;
};

/** A small borderless mascot that sits at the end of a heading, sized in `em` so it scales with the type. */
export function HeadingMascot({
  shape = "blob",
  face = "happy",
  color = "purple",
  size = "0.82em",
  tilt = 0,
  glow = "rgba(139,92,246,0.35)",
}: Props) {
  return (
    <span
      aria-hidden
      className="relative ml-[0.14em] inline-block align-[-0.12em]"
      style={{ width: size, height: size, transform: `rotate(${tilt}deg)` }}
    >
      <span
        className="absolute inset-[18%] rounded-full blur-xl"
        style={{ background: glow }}
      />
      <Mascot shape={shape} face={face} color={color} className="relative size-full scale-[1.25]" />
    </span>
  );
}

/** Keeps the last word and the mascot together so the mascot never wraps onto a line of its own. */
export function HeadingEnd({ children, ...mascot }: Props & { children: React.ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      {children}
      <HeadingMascot {...mascot} />
    </span>
  );
}
