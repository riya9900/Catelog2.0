"use client";

import { useQuery } from "convex/react";
import { useRef } from "react";
import { BalanceCards } from "@/modules/space/components/wallet/balance-cards";
import { CreditsFaq } from "@/modules/space/components/wallet/credits-faq";
import { TopupPanel } from "@/modules/space/components/wallet/topup-panel";
import { WalletHero } from "@/modules/space/components/wallet/wallet-hero";
import { api } from "../../../../../convex/_generated/api";

export default function WalletPage() {
  const wallet = useQuery(api.wallet.getWallet);
  const faqRef = useRef<HTMLElement>(null);

  return (
    <div className="flex-1 w-full h-full overflow-y-auto thin-scrollbar">
      <WalletHero
        onLearnMore={() =>
          faqRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          })
        }
      />
      <div className="space-y-5 px-6 py-6 sm:px-8 sm:py-7">
        <BalanceCards wallet={wallet} />
        <TopupPanel currentCredits={wallet?.credits ?? 0} />
        <CreditsFaq ref={faqRef} />
      </div>
    </div>
  );
}
