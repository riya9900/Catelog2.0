import { ArrowRight } from "lucide-react";
import Image from "next/image";

/**
 * Wallet hero: full-bleed soft sky photo with blossoms on the right, copy on the left.
 * Photo: Unsplash (DM2W2MJij6I), free under the Unsplash License.
 */
export function WalletHero({ onLearnMore }: { onLearnMore: () => void }) {
  return (
    <section className="relative isolate overflow-hidden border-b border-neutral-300 bg-linear-to-r from-[#d3e1f7] to-[#dbe7f8] dark:border-neutral-800">
      {/* Photo sits on the right part only, fading into the sky colour under the copy. */}
      <div className="absolute inset-y-0 right-0 left-[34%] -z-10 mask-[linear-gradient(to_right,transparent,black_22%)]">
        <Image
          src="/wallet/hero-blossom.jpg"
          alt=""
          fill
          priority
          sizes="70vw"
          className="-scale-x-100 object-cover object-[50%_58%]"
        />
      </div>

      <div className="flex min-h-[180px] flex-col justify-center px-6 py-7 sm:min-h-[200px] sm:px-8">
        <h1 className="max-w-md text-[26px] font-semibold leading-tight tracking-tight text-[#0b1d3f] sm:text-[28px]">
          Credits for every agent run
        </h1>
        <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#1f3558]">
          Top up once and run any cloud agent in the marketplace. Larger top-ups
          earn up to 20% extra credits.
        </p>
        <div>
          <button
            type="button"
            onClick={onLearnMore}
            className="group mt-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-[#0b1d3f] shadow-sm ring-1 ring-black/5 transition hover:bg-slate-50 cursor-pointer"
          >
            How credits work
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
