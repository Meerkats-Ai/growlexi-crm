import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import type { Task } from "@/server/db/schema";
import { NewTaskForm, TaskToggle, type Opt } from "./forms";

/** Tasks on a record (or a meeting): open first, Fathom-sourced items flagged. */
export async function TaskPanel({
  tasks,
  recordType,
  recordId,
  meetingId,
  users,
  title,
}: {
  tasks: { task: Task; ownerName: string | null }[];
  recordType?: "organization" | "contact" | "deal";
  recordId?: string;
  meetingId?: string;
  users: Opt[];
  title?: string;
}) {
  const [t, format] = await Promise.all([getTranslations("crm.task"), getFormatter()]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
      <h2 className="mb-3 font-serif text-h4 text-ink">{title ?? t("title")}</h2>
      <ul className="mb-4 space-y-2">
        {tasks.map(({ task, ownerName }) => {
          const overdue = !task.doneAt && task.dueDate && task.dueDate < today;
          return (
            <li key={task.id} className="flex items-start gap-3">
              <TaskToggle id={task.id} done={!!task.doneAt} title={task.title} />
              <div className="min-w-0 flex-1">
                <p className={cn("text-body-sm", task.doneAt ? "text-ink-muted line-through" : "text-ink")}>{task.title}</p>
                <p className="text-caption text-ink-muted">
                  {[
                    ownerName,
                    task.dueDate ? (overdue ? t("overdue", { date: format.dateTime(new Date(`${task.dueDate}T00:00:00`), { day: "numeric", month: "short" }) }) : format.dateTime(new Date(`${task.dueDate}T00:00:00`), { day: "numeric", month: "short" })) : null,
                    task.source === "fathom" ? t("fromFathom") : task.source === "automation" ? t("fromAutomation") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {task.meetingId && !meetingId && (
                    <>
                      {" · "}
                      <Link href={`/meetings/${task.meetingId}`} className="text-link hover:underline">
                        {t("meeting")}
                      </Link>
                    </>
                  )}
                </p>
              </div>
            </li>
          );
        })}
        {tasks.length === 0 && <li className="text-body-sm text-ink-muted">{t("none")}</li>}
      </ul>
      <NewTaskForm recordType={recordType} recordId={recordId} meetingId={meetingId} users={users} />
    </section>
  );
}
