"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const DATE_RANGES = ["last_7_days", "last_30_days", "last_90_days", "this_month", "last_month", "this_year"] as const;
const NO_GROUP = "__none__";

type Row = Record<string, unknown>;

function fmt(v: unknown): string {
  if (typeof v === "number") return v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (v === null || v === undefined) return "—";
  return String(v);
}

/** Pick metrics + a dimension they share, run POST /api/v1/otter/metrics, show rows. */
export function MetricsExplorer({ catalog }: { catalog: Record<string, string[]> }) {
  const t = useTranslations("analytics");
  const metricNames = useMemo(() => Object.keys(catalog).sort(), [catalog]);
  const [selected, setSelected] = useState<string[]>(metricNames.slice(0, 1));
  const [groupBy, setGroupBy] = useState<string>(NO_GROUP);
  const [dateRange, setDateRange] = useState<string>("last_30_days");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Only dimensions every selected metric can be grouped by.
  const dims = useMemo(() => {
    if (selected.length === 0) return [];
    return selected
      .map((m) => catalog[m] ?? [])
      .reduce((acc, d) => acc.filter((x) => d.includes(x)))
      .sort();
  }, [catalog, selected]);
  const effectiveGroup = dims.includes(groupBy) ? groupBy : NO_GROUP;

  function toggle(m: string, on: boolean) {
    setSelected((s) => (on ? [...s, m] : s.filter((x) => x !== m)));
  }

  async function run() {
    setBusy(true);
    setError(null);
    const body = {
      metrics: selected,
      ...(effectiveGroup !== NO_GROUP ? { groupBy: [effectiveGroup] } : {}),
      dateRange,
      orderBy: [`-${selected[0]}`],
      limit: 100,
    };
    const res = await fetch("/api/v1/otter/metrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok || !json?.success) {
      setRows(null);
      setError(json?.error?.message ?? json?.error ?? t("queryFailed"));
      return;
    }
    setRows((json.data?.rows as Row[]) ?? []);
  }

  const columns = rows?.length ? Object.keys(rows[0]) : [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_1fr]">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("metrics")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {metricNames.map((m) => (
              <div key={m} className="flex items-center gap-2">
                <Checkbox id={`m-${m}`} checked={selected.includes(m)} onCheckedChange={(v) => toggle(m, v === true)} />
                <Label htmlFor={`m-${m}`} className="font-mono text-xs font-normal">{m}</Label>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label>{t("groupBy")}</Label>
            <Select value={effectiveGroup} onValueChange={setGroupBy}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_GROUP}>{t("noGroup")}</SelectItem>
                {dims.map((d) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("dateRange")}</Label>
            <Select value={dateRange} onValueChange={setDateRange}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DATE_RANGES.map((r) => (
                  <SelectItem key={r} value={r}>{t(`ranges.${r}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button className="w-full" disabled={busy || selected.length === 0} onClick={run}>
            {busy ? t("running") : t("run")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("results")}</CardTitle>
        </CardHeader>
        <CardContent>
          {error && <p className="text-sm text-danger">{error}</p>}
          {!error && rows === null && <p className="text-sm text-muted-foreground">{t("hint")}</p>}
          {!error && rows?.length === 0 && <p className="text-sm text-muted-foreground">{t("noRows")}</p>}
          {!!rows?.length && (
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((c) => (
                    <TableHead key={c} className="font-mono text-xs">{c}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={i}>
                    {columns.map((c) => (
                      <TableCell key={c} className={typeof r[c] === "number" ? "text-right tabular-nums" : ""}>
                        {fmt(r[c])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
