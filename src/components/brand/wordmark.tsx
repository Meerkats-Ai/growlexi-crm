import { cn } from "@/lib/utils";

/**
 * GrowLexi logo (from growlexi.com): charcoal + lime on light surfaces, the
 * white version in dark mode. Height comes from `className` (e.g. h-6);
 * width follows the logo's 5.3:1 aspect ratio.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="GrowLexi CRM" className={cn("inline-flex h-6 items-center", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/growlexi-logo.png" alt="" className="h-full w-auto dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/growlexi-logo-white.png" alt="" className="hidden h-full w-auto dark:block" />
    </span>
  );
}
