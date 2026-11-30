import { useId, useState, type ReactNode } from "react";
import ExpandMoreOutlined from "@mui/icons-material/ExpandMoreOutlined";
import ExpandLessOutlined from "@mui/icons-material/ExpandLessOutlined";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import { TaskStatusBadge } from "./TaskStatusBadge";
import {
  checklistProgress,
  taskDescription,
  taskStatusKey,
  type Deliverable,
} from "@/lib/task-content";
import { plainText } from "@/lib/text";

type CompactTask = {
  id: string;
  title: string;
  status: string;
  due?: string | undefined;
  priority?: string | undefined;
  detail?: string | undefined;
  description?: string | null | undefined;
  subtasks?: Deliverable[] | undefined;
};

const statuses = [
  ["pending", "Pending"],
  ["in_progress", "In progress"],
  ["completed", "Done"],
  ["forwarded", "Forwarded"],
  ["postponed", "Postponed"],
  ["blocked", "Blocked"],
  ["cancelled", "Cancelled"],
  ["delegated", "Delegated"],
] as const;

export function CompactTaskList<T extends CompactTask>({
  items,
  renderDetails,
  renderActions,
  metadata,
  searchable = true,
  pageSize = 10,
  emptyMessage = "No tasks for this week yet.",
}: {
  items: T[];
  renderDetails: (item: T) => ReactNode;
  renderActions?: ((item: T) => ReactNode) | undefined;
  metadata?: ((item: T) => ReactNode) | undefined;
  searchable?: boolean;
  pageSize?: number;
  emptyMessage?: string;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ key: "", page: 1 });
  const filtered = items.filter(
    (item) =>
      (!status || taskStatusKey(item.status) === status) &&
      plainText(`${item.title} ${item.description ?? item.detail ?? ""}`)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const key = JSON.stringify([search, status, pageSize]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(pagination.key === key ? pagination.page : 1, pages);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const done = items.filter((item) => taskStatusKey(item.status) === "completed").length;
  return (
    <div className="compact-task-workspace">
      <div className="compact-task-overview">
        <strong>{items.length} tasks</strong>
        <span>{done} done</span>
        <span>{items.length - done} not completed</span>
      </div>
      {items.length > 0 && (
        <div className="compact-task-toolbar">
          {searchable && (
            <label className="compact-task-search">
              <SearchOutlined fontSize="small" />
              <input
                type="search"
                aria-label="Search weekly tasks"
                placeholder="Search tasks or deliverables"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          )}
          <div className="compact-task-filters" role="group" aria-label="Filter tasks by status">
            <button type="button" aria-pressed={!status} onClick={() => setStatus("")}>
              All <span>{items.length}</span>
            </button>
            {statuses.map(([value, label]) => {
              const count = items.filter((item) => taskStatusKey(item.status) === value).length;
              return count || status === value ? (
                <button
                  type="button"
                  key={value}
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                >
                  {label} <span>{count}</span>
                </button>
              ) : null;
            })}
          </div>
        </div>
      )}
      <div className="compact-task-list">
        <div className="compact-task-columns" aria-hidden="true">
          <span>Task</span>
          <span>Due / priority</span>
          <span>Deliverables</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {visible.map((item) => {
          const progress = checklistProgress(
            taskDescription(item.description ?? item.detail, item.subtasks),
          );
          const open = expanded === item.id;
          return (
            <article
              key={item.id}
              className="compact-task-row task-status-edge"
              data-task-status={taskStatusKey(item.status)}
            >
              <div className="compact-task-row-head">
                <div className="compact-task-name">
                  <button
                    type="button"
                    className="compact-task-title"
                    aria-expanded={open}
                    aria-controls={`${id}-${item.id}`}
                    onClick={() => setExpanded(open ? null : item.id)}
                  >
                    {plainText(item.title) || "Untitled task"}
                  </button>
                  {metadata && <div className="compact-task-meta">{metadata(item)}</div>}
                </div>
                <div className="compact-task-due">
                  <span>
                    {item.due
                      ? new Date(`${item.due}T12:00:00Z`).toLocaleDateString("en-GB", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })
                      : "No due date"}
                  </span>
                  <small>{item.priority ?? "Medium"} priority</small>
                </div>
                <div className="compact-task-progress">
                  {progress.total ? (
                    <>
                      <span>
                        {progress.done}/{progress.total} completed
                      </span>
                      <progress
                        aria-label={`Deliverables completed for ${plainText(item.title)}`}
                        max={progress.total}
                        value={progress.done}
                      />
                    </>
                  ) : (
                    <span>No checklist</span>
                  )}
                </div>
                <TaskStatusBadge status={item.status} />
                <div className="compact-task-actions">
                  {renderActions?.(item)}
                  <button
                    type="button"
                    className="compact-task-icon"
                    aria-label={`${open ? "Hide" : "Show"} details for ${plainText(item.title)}`}
                    aria-expanded={open}
                    aria-controls={`${id}-${item.id}`}
                    onClick={() => setExpanded(open ? null : item.id)}
                  >
                    {open ? (
                      <ExpandLessOutlined fontSize="small" />
                    ) : (
                      <ExpandMoreOutlined fontSize="small" />
                    )}
                  </button>
                </div>
              </div>
              {open && (
                <div id={`${id}-${item.id}`} className="compact-task-content">
                  {renderDetails(item)}
                </div>
              )}
            </article>
          );
        })}
        {!visible.length && (
          <p className="compact-task-empty">
            {items.length ? "No tasks match these filters." : emptyMessage}
          </p>
        )}
      </div>
      {filtered.length > pageSize && (
        <div className="compact-task-pagination">
          <span>
            {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, filtered.length)} of{" "}
            {filtered.length} tasks
          </span>
          <div>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPagination({ key, page: page - 1 })}
            >
              Previous
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPagination({ key, page: page + 1 })}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
