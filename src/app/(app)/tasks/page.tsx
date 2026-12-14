import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { getServerPrincipal } from "@/server/auth/session";
import { TaskListQuery } from "@/server/api/schemas";
import { taskService } from "@/server/services/activity.service";
import { options } from "@/server/services/options.service";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NewTaskForm, TaskToggle } from "@/components/crm/forms";

export const dynamic = "force-dynamic";

const PATH: Record<string, string> = { organization: "organizations", contact: "contacts", deal: "deals" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const principal = await getServerPrincipal();
  const raw = await searchParams;
  const q = TaskListQuery.parse({ mine: "true", ...raw });
  const [t, format, { rows, total }, users] = await Promise.all([getTranslations("crm.task"), getFormatter(), taskService.list(principal, q), options.users()]);
  const today = new Date().toISOString().slice(0, 10);
  const href = (p: Record<string, string>) => `?${new URLSearchParams({ filter: q.filter, mine: String(!!q.mine), ...p })}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-h3 font-normal text-ink">{t("titlePlural")}</h1>
        <p className="text-body-sm text-ink-muted">{t("count", { count: total })}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["open", "overdue", "done"] as const).map((f) => (
          <Button key={f} asChild size="sm" variant={q.filter === f ? "default" : "outline"}>
            <Link href={href({ filter: f })}>{t(`filters.${f}`)}</Link>
          </Button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        <Button asChild size="sm" variant={q.mine ? "default" : "outline"}>
          <Link href={href({ mine: "true" })}>{t("mine")}</Link>
        </Button>
        <Button asChild size="sm" variant={!q.mine ? "default" : "outline"}>
          <Link href={href({ mine: "false" })}>{t("everyone")}</Link>
        </Button>
      </div>
      <Card className="p-4">
        <NewTaskForm users={users} />
      </Card>
      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>{t("task")}</TableHead>
              <TableHead>{t("related")}</TableHead>
              <TableHead>{t("due")}</TableHead>
              <TableHead>{t("owner")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ task, ownerName, recordName }) => {
              const overdue = !task.doneAt && task.dueDate && task.dueDate < today;
              return (
                <TableRow key={task.id}>
                  <TableCell>
                    <TaskToggle id={task.id} done={!!task.doneAt} title={task.title} />
                  </TableCell>
                  <TableCell className={cn(task.doneAt && "text-ink-muted line-through")}>
                    {task.title}
                    {task.source !== "manual" && <span className="ml-2 text-caption text-ink-muted">{task.source === "fathom" ? t("fromFathom") : t("fromAutomation")}</span>}
                  </TableCell>
                  <TableCell>
                    {task.recordType && task.recordId ? (
                      <Link className="hover:underline" href={`/${PATH[task.recordType]}/${task.recordId}`}>
                        {recordName ?? task.recordType}
                      </Link>
                    ) : task.meetingId ? (
                      <Link className="hover:underline" href={`/meetings/${task.meetingId}`}>
                        {t("meeting")}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className={cn("tabular-nums", overdue ? "text-danger" : "text-ink-muted")}>
                    {task.dueDate ? format.dateTime(new Date(`${task.dueDate}T00:00:00`), { day: "numeric", month: "short" }) : "—"}
                  </TableCell>
                  <TableCell className="text-ink-muted">{ownerName ?? "—"}</TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-ink-muted">
                  {t("none")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
