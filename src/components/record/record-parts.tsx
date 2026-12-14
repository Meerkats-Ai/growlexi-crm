import { cn } from "@/lib/utils";

/*
 * Server-rendered building blocks of the organization / contact / deal record
 * pages: header, field cards, detail rows. Design rules: mostly
 * monochrome, status only as tint + icon + word, serif for names and numbers.
 */

export function RecordHeader({
  name,
  lines,
  badge,
  actions,
}: {
  name: string;
  lines: (string | null | undefined)[];
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const sub = lines.filter(Boolean).join(" · ");
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <div
          aria-hidden
          className="flex size-14 shrink-0 items-center justify-center rounded-full border border-line bg-surface font-serif text-h4 text-ink"
        >
          {initials}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-serif text-h3 font-normal text-ink">{name}</h1>
            {badge}
          </div>
          {sub && <p className="mt-0.5 truncate text-body-sm text-ink-muted">{sub}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function FieldCard({
  label,
  children,
  caption,
  className,
}: {
  label: string;
  children: React.ReactNode;
  caption?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface p-4 shadow-card", className)}>
      <span className="text-caption text-ink-muted">{label}</span>
      <div className="min-w-0 text-label text-ink">{children}</div>
      {caption && <div className="text-caption text-ink-muted">{caption}</div>}
    </div>
  );
}

export function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-0">
      <span className="text-body-sm text-ink-muted">{label}</span>
      <span className="text-right text-body-sm text-ink">{value ?? "—"}</span>
    </div>
  );
}
