"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";

const normalise = (t: string) => t.trim().toLowerCase().replace(/\s+/g, "_");

/** Editable tags on any record — PATCHes `{ tags }` to the record endpoint. */
export function TagEditor({ endpoint, tags }: { endpoint: string; tags: string[] }) {
  const t = useTranslations("tags");
  const router = useRouter();
  const [value, setValue] = useState("");
  const [current, setCurrent] = useState(tags);
  const [pending, startTransition] = useTransition();

  async function save(next: string[]) {
    const prev = current;
    setCurrent(next);
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: next }),
    });
    const json = await res.json().catch(() => null);
    if (!json?.success) {
      setCurrent(prev);
      toast.error(json?.error ?? t("error"));
      return;
    }
    startTransition(() => router.refresh());
  }

  function add() {
    const tag = normalise(value);
    setValue("");
    if (!tag || current.includes(tag)) return;
    void save([...current, tag]);
  }

  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap justify-end gap-1" aria-label={t("label")}>
        {current.map((tag) => (
          <li key={tag} className="inline-flex h-6 items-center gap-1 rounded-full bg-surface-warm pr-1 pl-2.5 text-caption text-ink-body">
            {tag}
            <button
              type="button"
              disabled={pending}
              onClick={() => save(current.filter((x) => x !== tag))}
              className="inline-flex size-4 items-center justify-center rounded-full text-ink-muted hover:bg-surface-sunken hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
              aria-label={t("remove", { tag })}
            >
              <X className="size-3" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <Input
        value={value}
        placeholder={t("add")}
        aria-label={t("add")}
        className="h-8"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
        onBlur={() => value.trim() && add()}
      />
    </div>
  );
}
