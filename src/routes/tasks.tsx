import { TaskDelegateDialog, TaskDelegationsPanel } from "@/components/TaskDelegations";
import { UploadField } from "@/components/UploadField";
import { TaskStatusBadge } from "@/components/TaskStatusBadge";
import { CompactTaskList } from "@/components/CompactTaskList";
import EditOutlined from "@mui/icons-material/EditOutlined";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { taskStatusKey } from "@/lib/task-content";
import { checklistProgress, startTaskDescription, taskDescription } from "@/lib/task-content";
import PlayArrowOutlined from "@mui/icons-material/PlayArrowOutlined";
import { SubtaskChecklist } from "@/components/SubtaskChecklist";
import { reportingWeek, forwardTaskPeriod } from "@/lib/weekly";
import { useBusinessAccess } from "@/lib/access";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, PageHeader, Pill } from "@/components/kit";
import { EmptyState, RecordActions, SearchField } from "@/components/RecordDialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TaskForm } from "@/components/WorkspaceForms";
import { useRole } from "@/lib/role";
import { commentTask, mutateApi, perform, saveRecord, useWorkspace } from "@/lib/workspace";
import type { Task } from "@/lib/data";
import { documentSchema } from "@/lib/models";
import { today } from "@/lib/access";
import {
  deleteFile,
  documentBlob,
  downloadBlob,
  saveFile,
  uploadDocument,
} from "@/lib/file-storage";
import { isDemo } from "@/lib/api";
import { meta } from "@/lib/meta";
import { departmentTasks } from "@/lib/department";
import { plainText, validDate } from "@/lib/text";
import { ReportingPagination } from "@/components/reporting/ReportingUI";

export const Route = createFileRoute("/tasks")({
  validateSearch: (raw: Record<string, unknown>): { scope?: "staff" | "mine" } =>
    raw["scope"] === "staff" ? { scope: "staff" } : {},
  head: () => ({ meta: meta("Tasks", "Track and update Amsol project tasks.") }),
  component: Tasks,
});
const cols = ["To do", "In progress", "Done", "Blocked", "Cancelled"] as const;

function Tasks() {
  const { mode, me } = useRole();
  const queryClient = useQueryClient();
  const routeSearch = Route.useSearch();
  const { tasks, projects, people, documents, businesses, person, project } = useWorkspace();
  const access = useBusinessAccess();
  const manages = (task: Task) =>
    !!access.permissions?.some(
      (grant) => grant.business === (task.business ?? "b0") && grant.manage,
    );
  const [edit, setEdit] = useState<Task | "new" | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [commenting, setCommenting] = useState<Task | null>(null);
  const [delegating, setDelegating] = useState<Task | null>(null);
  const [search, setSearch] = useState("");
  const [week, setWeek] = useState("");
  const [weekInput, setWeekInput] = useState("");
  const [view, setView] = useState("all");
  const thisWeek = reportingWeek();
  const activeWeek = view === "week" ? thisWeek : week;
  const [scope, setScope] = useState<"staff" | "mine">(routeSearch.scope ?? "mine");
  const [limit, setLimit] = useState(20);
  const [pagination, setPagination] = useState({ key: "", page: 1 });
  const [source, setSource] = useState("");
  const [priority, setPriority] = useState("");
  const [staff, setStaff] = useState("");
  const [business, setBusiness] = useState("");
  const departmentIds = new Set(
    departmentTasks(tasks, projects, people, me.dept).map((row) => row.id),
  );
  const list = tasks.filter(
    (task) =>
      ((mode === "ceo" && (scope === "mine" ? task.assignee === me.id : task.assignee !== me.id)) ||
        (mode !== "ceo" &&
          (mode === "department"
            ? departmentIds.has(task.id)
            : manages(task) || task.assignee === me.id))) &&
      (!activeWeek ||
        task.weekStart === activeWeek ||
        (!task.weekStart &&
          task.due >= activeWeek &&
          task.due <=
            new Date(new Date(`${activeWeek}T12:00:00Z`).getTime() + 6 * 86400000)
              .toISOString()
              .slice(0, 10))) &&
      (!source || task.source === source) &&
      (!priority || task.priority === priority) &&
      (!staff || task.assignee === staff) &&
      (!business || (task.business ?? "b0") === business) &&
      `${plainText(task.title)} ${plainText(task.description)}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const filterKey = JSON.stringify([search, week, source, priority, staff, business, scope, limit]);
  const page = Math.min(
    pagination.key === filterKey ? pagination.page : 1,
    Math.max(1, Math.ceil(list.length / limit)),
  );
  const visible = [...list]
    .sort((left, right) => left.due.localeCompare(right.due) || left.id.localeCompare(right.id))
    .slice((page - 1) * limit, page * limit);
  const renderTask = (task: Task, compact = false) => {
    const editable =
      mode === "ceo" ||
      manages(task) ||
      task.assignee === me.id ||
      project(task.project)?.lead === me.id;
    const attachments = documents.filter((doc) => doc.task === task.id);
    const canAttach =
      mode === "ceo" ||
      (!task.project && task.assignee === me.id) ||
      project(task.project)?.members.includes(me.id);
    return (
      <div
        key={task.id}
        className={compact ? "compact-task-existing-details" : "task-status-edge"}
        data-task-status={taskStatusKey(task.status)}
      >
        <Card className={compact ? "border-0 p-0 shadow-none" : "p-4"}>
          {!compact && (
            <>
              <div className="text-sm font-medium">{plainText(task.title)}</div>
              <div className="mt-2">
                <TaskStatusBadge status={task.status} />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{person(task.assignee).name}</span>
                {!!checklistProgress(taskDescription(task.description, task.subtasks)).total && (
                  <span>
                    {checklistProgress(taskDescription(task.description, task.subtasks)).done}/
                    {checklistProgress(taskDescription(task.description, task.subtasks)).total}{" "}
                    deliverables
                  </span>
                )}
              </div>
            </>
          )}
          {editable &&
            !checklistProgress(taskDescription(task.description, task.subtasks)).total && (
              <select
                aria-label={`Status for ${task.title}`}
                className="field-input mt-2 w-full py-1 text-xs"
                value={task.status}
                onChange={(event) =>
                  perform(() =>
                    saveRecord("tasks", {
                      ...task,
                      status: event.target.value as Task["status"],
                    }),
                  )
                }
              >
                {cols.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            )}
          {(mode === "ceo" || task.assignee === me.id) &&
            task.status !== "Done" &&
            task.status !== "Cancelled" && (
              <div className="mt-3 flex flex-wrap gap-2">
                {task.assignee === me.id && task.status === "To do" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      void perform(async () => {
                        await saveRecord("tasks", {
                          ...task,
                          description: startTaskDescription(
                            taskDescription(task.description, task.subtasks),
                          ),
                          subtasks: [],
                          status: "In progress",
                        });
                        await queryClient.invalidateQueries({ queryKey: ["weekly"] });
                      }, "Task started")
                    }
                  >
                    <PlayArrowOutlined fontSize="small" /> Start task
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void perform(async () => {
                      if (isDemo) {
                        await saveRecord("tasks", {
                          ...task,
                          ...forwardTaskPeriod(task),
                        });
                      } else {
                        await mutateApi(`/tasks/${task.id}/forward`, {
                          method: "POST",
                        });
                      }
                      await queryClient.invalidateQueries({ queryKey: ["weekly"] });
                    }, "Task moved to next week's plan")
                  }
                >
                  Forward to next week
                </Button>
                {!isDemo && mode !== "ceo" && task.assignee === me.id && (
                  <Button
                    type="button"
                    size="sm"
                    className="bg-brand-grey text-white hover:bg-brand-grey/90"
                    onClick={() => setDelegating(task)}
                  >
                    Delegate task
                  </Button>
                )}
              </div>
            )}
          <details
            className="mt-2 text-sm"
            open={compact || expanded.includes(task.id)}
            onToggle={(event) => {
              if (compact) return;
              const open = event.currentTarget.open;
              setExpanded((current) =>
                open
                  ? current.includes(task.id)
                    ? current
                    : [...current, task.id]
                  : current.filter((id) => id !== task.id),
              );
            }}
          >
            <summary className="cursor-pointer text-xs font-medium text-primary">
              Details{attachments.length ? ` (${attachments.length} files)` : ""}
              {task.ceoComment ? " / CEO comment" : ""}
            </summary>
            {task.project ? (
              <Link
                to="/projects/$id"
                params={{ id: task.project }}
                className="mt-1 block text-xs text-primary"
              >
                {project(task.project)?.name}
              </Link>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                {task.source?.replaceAll("_", " ") ?? "Weekly work"}
                {task.weekStart ? ` | Week of ${task.weekStart}` : ""}
              </p>
            )}
            <SubtaskChecklist task={task} editable={editable} compactActions={compact} />
            {task.ceoComment && (
              <div className="mt-3 rounded-md border-l-2 border-primary bg-muted/50 p-3 text-sm">
                <div className="mb-1 text-xs font-semibold text-muted-foreground">CEO comment</div>
                <p className="whitespace-pre-wrap">{task.ceoComment}</p>
              </div>
            )}
            {(attachments.length > 0 || canAttach) && (
              <div className="mt-3 space-y-2 border-t pt-3">
                {attachments.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    className="block text-left text-xs text-primary underline"
                    onClick={async () => {
                      try {
                        downloadBlob(await documentBlob(doc), doc.name);
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Download failed.");
                      }
                    }}
                  >
                    {doc.name}
                  </button>
                ))}
                {canAttach && (
                  <div>
                    <UploadField
                      compact
                      aria-label={`Attach document or image to ${task.title}`}
                      accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                      onChange={async (event) => {
                        const input = event.currentTarget;
                        const file = input.files?.[0];
                        input.value = "";
                        if (!file) return;
                        if (file.size > 25 * 1024 * 1024) {
                          toast.error("Choose a file no larger than 25 MB.");
                          return;
                        }
                        const fileKey = crypto.randomUUID();
                        const doc = documentSchema.parse({
                          id: crypto.randomUUID(),
                          name: file.name,
                          folder: "Task attachments",
                          access: task.project ? "project" : "restricted",
                          allowed: task.project ? undefined : [me.id],
                          owner: me.id,
                          updated: today(),
                          project: task.project || undefined,
                          task: task.id,
                          fileKey,
                          mime: file.type || "application/octet-stream",
                        });
                        await perform(async () => {
                          if (!isDemo) return uploadDocument(doc, file);
                          await saveFile(fileKey, file);
                          try {
                            await saveRecord("documents", doc);
                          } catch (error) {
                            await deleteFile(fileKey).catch(() => {});
                            throw error;
                          }
                        }, "Attachment uploaded");
                      }}
                    />
                  </div>
                )}
              </div>
            )}
            {editable && (
              <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3">
                {(mode === "ceo" ||
                  manages(task) ||
                  project(task.project)?.lead === me.id ||
                  (!task.project && task.assignee === me.id)) && (
                  <RecordActions
                    collection="tasks"
                    id={task.id}
                    label={task.title}
                    onEdit={() => setEdit(task)}
                  />
                )}
              </div>
            )}
            {mode === "ceo" && (
              <button
                type="button"
                className="mt-3 text-xs font-medium text-primary underline"
                onClick={() => setCommenting(task)}
              >
                {task.ceoComment ? "Edit CEO comment" : "Add CEO comment"}
              </button>
            )}
          </details>
        </Card>
      </div>
    );
  };
  const canCreate = true;
  return (
    <div>
      <TaskDelegationsPanel />
      <PageHeader
        title={
          mode === "ceo"
            ? scope === "mine"
              ? "My tasks"
              : "Staff tasks"
            : mode === "department"
              ? "Department tasks"
              : "My tasks"
        }
        subtitle="Assign work and track it through completion"
        action={
          canCreate && (
            <button className="action-button" onClick={() => setEdit("new")}>
              New task
            </button>
          )
        }
      />
      <Tabs value={view} onValueChange={setView}>
        <TabsList className="mb-5">
          <TabsTrigger value="all">All tasks</TabsTrigger>
          <TabsTrigger value="week">This week's tasks</TabsTrigger>
        </TabsList>
        <SearchField value={search} onChange={setSearch} placeholder="Search tasks" />
        <div className="mb-5 flex flex-wrap gap-3">
          {mode === "ceo" && (
            <label className="field-label">
              View
              <select
                aria-label="Task view"
                className="field-input"
                value={scope}
                onChange={(event) => {
                  setScope(event.target.value as typeof scope);
                  setStaff("");
                }}
              >
                <option value="mine">My tasks</option>
                <option value="staff">Staff tasks</option>
              </select>
            </label>
          )}
          {view === "all" && (
            <label className="field-label">
              Period
              <input
                className="field-input"
                type="date"
                aria-label="Task period"
                value={weekInput}
                onChange={(event) => setWeekInput(event.target.value)}
              />
              <button
                type="button"
                className="rounded-md bg-primary px-3 py-1 text-xs text-primary-foreground disabled:opacity-50"
                disabled={!!weekInput && !validDate(weekInput)}
                onClick={() =>
                  setWeek(weekInput ? reportingWeek(new Date(`${weekInput}T12:00:00Z`)) : "")
                }
              >
                Apply period
              </button>
            </label>
          )}
          {view === "week" && (
            <p className="self-center text-sm text-muted-foreground">Week of {thisWeek}</p>
          )}
          {mode === "ceo" && scope === "staff" && (
            <label className="field-label">
              Staff
              <select
                aria-label="Task staff"
                className="field-input"
                value={staff}
                onChange={(event) => setStaff(event.target.value)}
              >
                <option value="">All staff</option>
                {people
                  .filter((member) => member.id !== me.id)
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className="field-label">
            Work type
            <select
              className="field-input"
              value={source}
              onChange={(event) => setSource(event.target.value)}
            >
              <option value="">All</option>
              {["planned", "ad_hoc", "contingency", "project"].map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Priority
            <select
              className="field-input"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="">All</option>
              {["Urgent", "High", "Medium", "Low"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Business
            <select
              className="field-input"
              value={business}
              onChange={(event) => setBusiness(event.target.value)}
            >
              <option value="">All assigned businesses</option>
              {businesses.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Limit
            <select
              aria-label="Task limit"
              className="field-input"
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
            >
              {[10, 20, 50].map((value) => (
                <option key={value} value={value}>
                  {value} tasks
                </option>
              ))}
            </select>
          </label>
        </div>
        <TabsContent value="all">
          <div className="grid gap-5 md:grid-cols-3">
            {cols.map((status) => (
              <section key={status}>
                <div className="mb-3 flex items-center justify-between text-sm font-semibold">
                  {status}
                  <Pill>{list.filter((task) => task.status === status).length}</Pill>
                </div>
                <div className="space-y-3">
                  {!visible.some((task) => task.status === status) && (
                    <EmptyState>No tasks in this column.</EmptyState>
                  )}
                  {visible.filter((task) => task.status === status).map((task) => renderTask(task))}
                </div>
              </section>
            ))}
          </div>
          <ReportingPagination
            page={page}
            total={list.length}
            limit={limit}
            onPage={(page) => setPagination({ key: filterKey, page })}
          />
        </TabsContent>
        <TabsContent value="week">
          <CompactTaskList
            items={[...list].sort(
              (left, right) => left.due.localeCompare(right.due) || left.id.localeCompare(right.id),
            )}
            searchable={false}
            pageSize={limit}
            metadata={(task) =>
              `${person(task.assignee).name} | ${project(task.project)?.name ?? task.source?.replaceAll("_", " ") ?? "Weekly work"}`
            }
            renderActions={(task) =>
              mode === "ceo" ||
              manages(task) ||
              project(task.project)?.lead === me.id ||
              (!task.project && task.assignee === me.id) ? (
                <button
                  type="button"
                  className="compact-task-icon filled"
                  aria-label={`Edit ${plainText(task.title)}`}
                  title="Edit task"
                  onClick={() => setEdit(task)}
                >
                  <EditOutlined fontSize="small" />
                </button>
              ) : null
            }
            renderDetails={(task) => renderTask(task, true)}
          />
        </TabsContent>
      </Tabs>
      {edit && (
        <TaskForm record={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />
      )}
      {commenting && <TaskCommentDialog task={commenting} onClose={() => setCommenting(null)} />}
      {delegating && <TaskDelegateDialog task={delegating} onClose={() => setDelegating(null)} />}
    </div>
  );
}

function TaskCommentDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const [comment, setComment] = useState(task.ceoComment ?? "");
  const [saving, setSaving] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>CEO comment</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <label className="field-label">
          Comment
          <textarea
            className="field-input min-h-32"
            maxLength={10000}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              const saved = await perform(() => commentTask(task.id, comment), "CEO comment saved");
              setSaving(false);
              if (saved) onClose();
            }}
          >
            Save comment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
