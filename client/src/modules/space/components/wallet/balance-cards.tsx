import type { ReactNode } from "react";
import {
  HoldIllustration,
  WalletIllustration,
  WithdrawIllustration,
} from "./wallet-illustrations";

/** "5h 20m" and "Nov 12, 3:40 PM" for the next time held earnings clear. */
function releaseIn(at: number) {
  const ms = Math.max(0, at - Date.now());
  const mins = Math.ceil(ms / 60_000);
  const h = Math.floor(mins / 60);
  const left =
    h >= 24
      ? `${Math.floor(h / 24)}d ${h % 24}h`
      : h > 0
        ? `${h}h ${mins % 60}m`
        : `${mins}m`;
  const when = new Date(at).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return { left, when };
}

function Card({
  label,
  art,
  value,
  unit,
  children,
}: {
  label: string;
  art: ReactNode;
  value: string;
  unit: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-300 bg-white py-4 pr-3 pl-5 dark:border-neutral-800 dark:bg-neutral-950">
      <div className="min-w-0">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold tracking-tight text-foreground">
            {value}
          </span>
          <span className="text-xs text-muted-foreground">{unit}</span>
        </div>
        <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
          {children}
        </div>
      </div>
      <div className="w-[104px] shrink-0">{art}</div>
    </div>
  );
}

type WalletData = {
  credits?: number;
  escrow?: number;
  withdrawableCredits?: number;
  withdrawableUsd?: string;
  totalUsd?: string;
  pendingCredits?: number;
  nextReleaseAt?: number | null;
};

export function BalanceCards({ wallet }: { wallet: WalletData | undefined }) {
  const credits = wallet?.credits ?? 0;
  const escrow = wallet?.escrow ?? 0;
  const pending = wallet?.pendingCredits ?? 0;
  const release = wallet?.nextReleaseAt
    ? releaseIn(wallet.nextReleaseAt)
    : null;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Card
        label="Total balance"
        art={<WalletIllustration />}
        value={credits.toLocaleString()}
        unit="credits"
      >
        <p>≈ ${wallet?.totalUsd ?? "0.00"} USD</p>
      </Card>
      <Card
        label="Available to withdraw"
        art={<WithdrawIllustration />}
        value={`$${wallet?.withdrawableUsd ?? "0.00"}`}
        unit="USD"
      >
        <p>
          {(wallet?.withdrawableCredits ?? 0).toLocaleString()} credits · $5
          reserve kept
        </p>
      </Card>
      <Card
        label="On hold"
        art={<HoldIllustration />}
        value={`$${((escrow + pending) / 100).toFixed(2)}`}
        unit="USD"
      >
        <p>{escrow.toLocaleString()} credits held for active runs</p>
        {pending > 0 && release && (
          <p className="text-foreground">
            ${(pending / 100).toFixed(2)} earnings clear in {release.left} (
            {release.when})
          </p>
        )}
      </Card>
    </div>
  );
}
