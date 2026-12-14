"use client";

import { Streamdown } from "streamdown";

/** Renders Fathom's markdown summaries (and other long text). */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-sm max-w-none text-body-sm text-ink-body [&_a]:text-link [&_h1]:mt-3 [&_h1]:text-label [&_h2]:mt-3 [&_h2]:text-label [&_h3]:mt-2 [&_h3]:text-label [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5">
      <Streamdown>{children}</Streamdown>
    </div>
  );
}
