"use client";

/**
 * Ported from otter frontend/src/chat-app/components/ai-elements/shimmer.jsx —
 * the animated "thinking" text shimmer.
 */
import { memo, useMemo } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const ShimmerComponent = ({
  children,
  className,
  duration = 2,
  spread = 2,
}: {
  children: string;
  className?: string;
  duration?: number;
  spread?: number;
}) => {
  const dynamicSpread = useMemo(() => (children?.length ?? 0) * spread, [children, spread]);

  return (
    <motion.p
      animate={{ backgroundPosition: "0% center" }}
      className={cn(
        "relative inline-block bg-[length:250%_100%,auto] bg-clip-text text-transparent",
        "[--bg:linear-gradient(90deg,#0000_calc(50%-var(--spread)),var(--background),#0000_calc(50%+var(--spread)))] [background-repeat:no-repeat,padding-box]",
        className,
      )}
      initial={{ backgroundPosition: "100% center" }}
      style={{
        ["--spread" as string]: `${dynamicSpread}px`,
        backgroundImage:
          "var(--bg), linear-gradient(var(--muted-foreground), var(--muted-foreground))",
      }}
      transition={{ duration, ease: "linear", repeat: Number.POSITIVE_INFINITY }}
    >
      {children}
    </motion.p>
  );
};

export const Shimmer = memo(ShimmerComponent);
