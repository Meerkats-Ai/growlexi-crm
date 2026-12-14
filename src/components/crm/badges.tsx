import { cn } from "@/lib/utils";

/** Stage tints use the "pack" colours (charts & stage tags only). */
const TONE: Record<string, string> = {
  // action centre priority
  high: "bg-danger-tint text-danger",
  medium: "bg-warning-tint text-warning",
  low: "bg-surface-sunken text-ink-muted",
  // deals
  discovery: "bg-surface-sunken text-ink",
  qualified: "bg-navy-tint text-navy-ink",
  proposal: "bg-olive-tint text-olive-ink",
  negotiation: "bg-terracotta-tint text-terracotta-ink",
  won: "bg-success-tint text-success",
  lost: "bg-danger-tint text-danger",
  // orgs
  prospect: "bg-surface-sunken text-ink",
  engaged: "bg-navy-tint text-navy-ink",
  customer: "bg-success-tint text-success",
  churned: "bg-danger-tint text-danger",
  partner: "bg-burgundy-tint text-burgundy-ink",
  // contacts
  lead: "bg-surface-sunken text-ink",
  active: "bg-navy-tint text-navy-ink",
  inactive: "bg-surface-sunken text-ink-muted",
  // meetings
  fathom: "bg-burgundy-tint text-burgundy-ink",
  google_calendar: "bg-navy-tint text-navy-ink",
  manual: "bg-surface-sunken text-ink",
  scheduled: "bg-navy-tint text-navy-ink",
  completed: "bg-success-tint text-success",
  cancelled: "bg-surface-sunken text-ink-muted",
};

export function Pill({ value, label, className }: { value: string; label: string; className?: string }) {
  return <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-caption font-medium whitespace-nowrap", TONE[value] ?? "bg-surface-sunken text-ink", className)}>{label}</span>;
}
