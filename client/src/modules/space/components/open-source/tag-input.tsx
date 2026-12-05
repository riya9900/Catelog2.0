"use client";

import { useState } from "react";
import { X } from "lucide-react";

/** Chips input: Enter or comma adds, Backspace on an empty field removes the last chip. */
export function TagInput({
  value,
  onChange,
  placeholder,
  max,
  validate,
  mono,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  max: number;
  /** Return a message to reject an entry. */
  validate?: (entry: string) => string | null;
  mono?: boolean;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = (raw: string) => {
    const entry = raw.trim().replace(/,$/, "").trim();
    if (!entry) return;
    if (value.some((v) => v.toLowerCase() === entry.toLowerCase())) {
      setText("");
      return;
    }
    if (value.length >= max) return setError(`You can add up to ${max}.`);
    const problem = entry.length > 80 ? "That's too long." : validate?.(entry);
    if (problem) return setError(problem);
    onChange([...value, entry]);
    setText("");
    setError(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-zinc-300 bg-background px-2 py-1.5 shadow-2xs transition-all focus-within:border-foreground focus-within:ring-2 focus-within:ring-foreground/10 dark:border-zinc-700">
        {value.map((v) => (
          <span
            key={v}
            className={`inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/15 py-0.5 pl-2 pr-1 text-xs font-medium text-foreground ${mono ? "font-mono" : ""}`}
          >
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange(value.filter((x) => x !== v))}
              className="flex size-4 cursor-pointer items-center justify-center rounded hover:bg-violet-500/25"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => {
            if (e.target.value.endsWith(",")) add(e.target.value);
            else {
              setText(e.target.value);
              setError(null);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => text.trim() && add(text)}
          placeholder={value.length ? "" : placeholder}
          disabled={value.length >= max}
          spellCheck={false}
          className={`min-w-32 flex-1 bg-transparent px-1 text-sm text-foreground outline-none placeholder:text-zinc-500 dark:placeholder:text-zinc-400 ${mono ? "font-mono" : ""}`}
        />
      </div>
      {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
