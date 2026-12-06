"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { ArrowDown, Check } from "lucide-react";

export interface AgreementDraft {
  /** True once the notice has been scrolled to the end. */
  readToEnd: boolean;
  confirm: string;
}

export const EMPTY_AGREEMENT: AgreementDraft = { readToEnd: false, confirm: "" };

export const CONFIRM_WORD = "CONFIRM";

export const agreementOk = (a: AgreementDraft) => a.readToEnd && a.confirm.trim() === CONFIRM_WORD;

const NOTICE: Array<{ title: string; body: string[] }> = [
  {
    title: "1. What you are submitting",
    body: [
      "You are asking Catelog to list a public, open-source, self-hosted agent. Catelog shows information about your agent, such as its name, description, README, screenshots and setup instructions. Catelog does not host, run, or distribute your agent.",
    ],
  },
  {
    title: "2. Your right to list it",
    body: [
      "You confirm that the repository is public and carries an open-source license, and that you are allowed to list it. You do not have to be the original author, but you must not claim authorship that is not yours.",
      "If you are the original maintainer of a repository that someone else listed, you may ask to claim the listing.",
    ],
  },
  {
    title: "3. Accuracy of what you provide",
    body: [
      "Everything you enter must be accurate and not misleading. This includes categories, runtime types, models, frameworks, environment variable names and setup instructions. Do not enter secrets, API keys, passwords or private URLs anywhere in your listing.",
    ],
  },
  {
    title: "4. No review of your code",
    body: [
      "Catelog reads public repository details and the manifest you declare. It does not scan, audit, test or run your code, and a listing is not an endorsement or a security guarantee. People who install your agent do so at their own risk and on their own machines.",
    ],
  },
  {
    title: "5. Your responsibility",
    body: [
      "You are responsible for your agent, its documentation and its updates. Your agent must not contain malware, hidden data collection, or code designed to harm users or their systems, and it must not infringe anyone else's rights or break the law.",
    ],
  },
  {
    title: "6. Removal",
    body: [
      "Catelog may change, hide or remove a listing at any time, for example if it breaks these terms, the repository is deleted or made private, the license changes, or a valid complaint is received. You may ask for your listing to be removed at any time.",
    ],
  },
  {
    title: "7. No warranty and limited liability",
    body: [
      "Listings are provided as is. To the fullest extent the law allows, Catelog is not liable for any loss or damage that results from a listed agent, from the information in a listing, or from a listing being changed or removed.",
    ],
  },
  {
    title: "8. Changes to this notice",
    body: [
      "Catelog may update this notice. If the changes are material, you may be asked to accept it again before you update your listing.",
    ],
  },
  {
    title: "Acceptance",
    body: [
      "By typing CONFIRM below, you state that you have read this notice to the end, that you understand it, and that you agree to it.",
    ],
  },
];

export function AgreementStep({
  value,
  onChange,
}: {
  value: AgreementDraft;
  onChange: (v: AgreementDraft) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);

  const check = useCallback(() => {
    const el = boxRef.current;
    if (!el || value.readToEnd) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 8) onChange({ ...value, readToEnd: true });
  }, [value, onChange]);

  // A short notice that already fits without scrolling counts as read.
  useEffect(() => {
    check();
  }, [check]);

  const scrollToBottom = () => boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: "smooth" });

  const typed = value.confirm.trim();
  const matches = typed === CONFIRM_WORD;

  return (
    <div className="flex h-full min-h-[420px] min-w-0 flex-col gap-5">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
        <div
          ref={boxRef}
          onScroll={check}
          tabIndex={0}
          aria-label="Legal notice"
          className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-foreground outline-none"
        >
          {NOTICE.map((s) => (
            <section key={s.title} className="space-y-1.5">
              <h3 className="text-sm font-semibold text-foreground">{s.title}</h3>
              {s.body.map((p, i) => (
                <p key={i} className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-muted/40 px-4 py-2.5">
          {value.readToEnd ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Check className="size-3.5" strokeWidth={3} />
              You have read the whole notice
            </span>
          ) : (
            <span className="text-xs text-zinc-700 dark:text-zinc-300">Scroll to the end to continue.</span>
          )}
          <button
            type="button"
            onClick={scrollToBottom}
            disabled={value.readToEnd}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-colors hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowDown className="size-3.5" />
            Scroll to bottom
          </button>
        </div>
      </div>

      <div className="shrink-0 space-y-2">
        <label htmlFor="agreement-confirm" className="text-sm font-medium text-foreground">
          Type <span className="font-mono font-semibold">{CONFIRM_WORD}</span> to accept
        </label>
        <input
          id="agreement-confirm"
          value={value.confirm}
          disabled={!value.readToEnd}
          onChange={(e) => onChange({ ...value, confirm: e.target.value.slice(0, 20) })}
          placeholder={value.readToEnd ? CONFIRM_WORD : "Read the notice to the end first"}
          spellCheck={false}
          autoComplete="off"
          className={`h-10 w-full rounded-lg border bg-background px-3 font-mono text-sm text-foreground shadow-2xs outline-none transition-all placeholder:font-sans placeholder:text-zinc-500 focus:ring-2 focus:ring-foreground/10 disabled:cursor-not-allowed disabled:opacity-50 dark:placeholder:text-zinc-400 ${
            matches ? "border-foreground" : "border-zinc-300 focus:border-foreground dark:border-zinc-700"
          }`}
        />
        {typed && !matches && (
          <p className="text-xs text-zinc-700 dark:text-zinc-300">Type CONFIRM in capital letters, exactly.</p>
        )}
      </div>
    </div>
  );
}
