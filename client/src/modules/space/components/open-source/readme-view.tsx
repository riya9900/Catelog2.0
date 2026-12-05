"use client";

import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

/** Read-only README rendering. Raw HTML is not allowed; relative links and images point back to the GitHub repo. */
export function ReadmeView({ markdown, repo, branch }: { markdown: string; repo: string; branch: string }) {
  const resolve = (url: string, isImage: boolean) => {
    if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(url)) return defaultUrlTransform(url);
    const path = url.replace(/^\.?\//, "");
    return isImage
      ? `https://raw.githubusercontent.com/${repo}/${branch}/${path}`
      : `https://github.com/${repo}/blob/${branch}/${path}`;
  };

  return (
    <div className="flex flex-col gap-3 break-words text-sm leading-relaxed text-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url, key) => resolve(url, key === "src")}
        components={{
          h1: ({ children }) => <h3 className="border-b border-border pb-1.5 text-lg font-semibold">{children}</h3>,
          h2: ({ children }) => <h4 className="border-b border-border pb-1 text-base font-semibold">{children}</h4>,
          h3: ({ children }) => <h5 className="text-sm font-semibold">{children}</h5>,
          h4: ({ children }) => <h5 className="text-sm font-semibold">{children}</h5>,
          p: ({ children }) => <p>{children}</p>,
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-violet-700 underline underline-offset-2 dark:text-violet-300"
            >
              {children}
            </a>
          ),
          img: ({ src, alt }) =>
            typeof src === "string" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={alt ?? ""} className="max-h-64 max-w-full rounded-lg border border-border" />
            ) : null,
          ul: ({ children }) => <ul className="ml-5 list-disc space-y-1">{children}</ul>,
          ol: ({ children }) => <ol className="ml-5 list-decimal space-y-1">{children}</ol>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-violet-500/60 pl-3">{children}</blockquote>
          ),
          hr: () => <hr className="border-border" />,
          code: ({ className, children }) =>
            className ? (
              <code className={`${className} font-mono text-xs`}>{children}</code>
            ) : (
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{children}</code>
            ),
          pre: ({ children }) => (
            <pre className="overflow-x-auto rounded-lg border border-border bg-muted p-3">{children}</pre>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-muted">{children}</thead>,
          th: ({ children }) => <th className="border-b border-border px-3 py-2 font-semibold">{children}</th>,
          td: ({ children }) => <td className="border-b border-border px-3 py-2">{children}</td>,
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
