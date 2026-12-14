"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRightLeft, CalendarClock, ExternalLink, Mail, Phone, Sparkles, StickyNote, Video, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FeedItem, FeedKind } from "@/server/services/record-feed.service";

const FILTERS = ["all", "meeting", "note", "call", "email", "stage"] as const;
type Filter = (typeof FILTERS)[number];

const ICON: Record<FeedKind, LucideIcon> = {
  meeting: Video,
  note: StickyNote,
  call: Phone,
  email: Mail,
  stage: ArrowRightLeft,
  created: Sparkles,
};

/** Chronological record timeline: meetings (Fathom summaries), notes, calls, emails, stage changes. */
export function ActivityFeed({ items }: { items: FeedItem[] }) {
  const t = useTranslations("record.feed");
  const format = useFormatter();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const counts = useMemo(() => {
    const c: Partial<Record<FeedKind, number>> = {};
    for (const i of items) c[i.kind] = (c[i.kind] ?? 0) + 1;
    return c;
  }, [items]);

  const visible = filter === "all" ? items : items.filter((i) => i.kind === filter);
  const when = (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <section aria-labelledby="activity-title" className="rounded-xl border border-line bg-surface p-6 shadow-card">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="activity-title" className="font-serif text-h4 text-ink">
          {t("title")}
        </h2>
        <div role="tablist" aria-label={t("title")} className="inline-flex flex-wrap gap-1 rounded-full bg-surface-sunken p-1">
          {FILTERS.map((f) => {
            const n = f === "all" ? items.length : (counts[f] ?? 0);
            if (f !== "all" && n === 0) return null;
            const active = filter === f;
            return (
              <button
                key={f}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f)}
                className={cn(
                  "h-7 rounded-full px-3 text-caption font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:outline-none",
                  active ? "bg-action text-on-action" : "text-ink hover:bg-line",
                )}
              >
                {t(`filters.${f}`)} <span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="py-8 text-center text-body-sm text-ink-muted">{t("empty")}</p>
      ) : (
        <ol className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-line">
          {visible.map((i) => {
            const Icon = i.kind === "meeting" && i.meta?.status === "scheduled" ? CalendarClock : ICON[i.kind];
            const long = (i.body?.length ?? 0) > 420;
            const expanded = open[i.id];
            return (
              <li key={i.id} className="relative flex gap-4">
                <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface-warm">
                  <Icon className="size-4 text-ink" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="text-label text-ink">
                      {i.kind === "meeting" ? (
                        <Link href={i.href ?? "#"} className="hover:underline">
                          {i.title}
                        </Link>
                      ) : i.kind === "stage" || i.kind === "created" ? (
                        i.title
                      ) : (
                        t(`kinds.${i.kind}`)
                      )}
                    </p>
                    <time dateTime={i.at} className="text-caption text-ink-muted tabular-nums">
                      {when(i.at)}
                    </time>
                  </div>
                  {i.body && (
                    <div className="mt-1 text-body-sm whitespace-pre-wrap text-ink-body">
                      {long && !expanded ? `${i.body.slice(0, 420)}…` : i.body}
                      {long && (
                        <button className="ml-1 text-link hover:underline" onClick={() => setOpen({ ...open, [i.id]: !expanded })}>
                          {expanded ? t("less") : t("more")}
                        </button>
                      )}
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-caption text-ink-muted">
                    {i.who && <span>{t("by", { name: i.who })}</span>}
                    {i.meta?.source && (
                      <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-ink">{t(`sources.${i.meta.source}`)}</span>
                    )}
                    {i.meta?.status === "scheduled" && <span className="rounded-full bg-navy-tint px-2 py-0.5 text-navy-ink">{t("upcoming")}</span>}
                    {i.meta?.recordingUrl && (
                      <a href={i.meta.recordingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-link hover:underline">
                        {t("recording")} <ExternalLink className="size-3" aria-hidden />
                      </a>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
