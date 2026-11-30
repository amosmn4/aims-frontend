import { useState } from "react";
import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import AddOutlined from "@mui/icons-material/AddOutlined";
import { Button } from "@/components/ui/button";
import { useWeeklyAi, type AiPlanTask, type WeeklyAiRequest } from "@/lib/weekly-ai";

function useAsk() {
  const ai = useWeeklyAi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async <T,>(
    body: WeeklyAiRequest,
    pick: (reply: Awaited<ReturnType<typeof ai.ask>>) => T,
  ) => {
    setBusy(true);
    setError("");
    try {
      return pick(await ai.ask(body));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "AI could not help right now.");
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { ...ai, busy, error, run };
}

const limitTitle = (remaining: number) => `${remaining} AI requests left today`;

export function AiFieldHelp({
  value,
  onApply,
  suggest,
  rephrase,
  disabled,
}: {
  value: string;
  onApply: (text: string) => void;
  suggest?: (() => WeeklyAiRequest) | undefined;
  rephrase: (text: string) => WeeklyAiRequest;
  disabled?: boolean | undefined;
}) {
  const ai = useAsk();
  const [draft, setDraft] = useState<string | null>(null);
  if (!ai.available) return null;
  const ask = async (body: WeeklyAiRequest) => {
    const text = await ai.run(body, (reply) => reply.text ?? "");
    if (text !== undefined) setDraft(text);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" title={limitTitle(ai.remaining)}>
        {suggest && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || ai.busy || !ai.remaining}
            onClick={() => void ask(suggest())}
          >
            <AutoAwesomeOutlined fontSize="inherit" /> Suggest from my work
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || ai.busy || !ai.remaining || value.trim().length < 3}
          onClick={() => void ask(rephrase(value))}
        >
          <AutoAwesomeOutlined fontSize="inherit" /> Rephrase
        </Button>
        {ai.busy && <span className="self-center text-xs text-muted-foreground">Thinking...</span>}
      </div>
      {ai.error && (
        <p role="alert" className="text-xs text-destructive">
          {ai.error}
        </p>
      )}
      {draft !== null && (
        <div className="rounded-lg border bg-muted/40 p-3 text-sm">
          <textarea
            aria-label="AI suggestion"
            className="field-input min-h-20 bg-background"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="mt-2 flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!draft.trim()}
              onClick={() => {
                onApply(draft.trim());
                setDraft(null);
              }}
            >
              Use this text
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
              Discard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AiDeliverables({
  title,
  detail,
  onApply,
  disabled,
}: {
  title: string;
  detail: string;
  onApply: (items: string[]) => void;
  disabled?: boolean | undefined;
}) {
  const ai = useAsk();
  const [items, setItems] = useState<string[] | null>(null);
  if (!ai.available) return null;
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        title={limitTitle(ai.remaining)}
        disabled={disabled || ai.busy || !ai.remaining || !title.trim()}
        onClick={async () => {
          const result = await ai.run(
            { job: "deliverables", title, text: detail },
            (reply) => reply.items ?? [],
          );
          if (result) setItems(result);
        }}
      >
        <AutoAwesomeOutlined fontSize="inherit" />
        {ai.busy ? "Thinking..." : "Write deliverables"}
      </Button>
      {ai.error && (
        <p role="alert" className="text-xs text-destructive">
          {ai.error}
        </p>
      )}
      {items && (
        <div className="rounded-lg border bg-muted/40 p-3 text-sm">
          <EditableList items={items} onChange={setItems} label="Deliverable" />
          <div className="mt-2 flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!items.some((item) => item.trim())}
              onClick={() => {
                onApply(items.filter((item) => item.trim()));
                setItems(null);
              }}
            >
              Add deliverables
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setItems(null)}>
              Discard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function EditableList({
  items,
  onChange,
  label,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  label: string;
}) {
  return (
    <div className="space-y-1.5">
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            aria-label={`${label} ${index + 1}`}
            className="field-input bg-background py-1.5"
            value={item}
            maxLength={200}
            onChange={(event) =>
              onChange(items.map((row, at) => (at === index ? event.target.value : row)))
            }
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(items.filter((_, at) => at !== index))}
          >
            <CloseOutlined fontSize="small" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={() => onChange([...items, ""])}>
        <AddOutlined fontSize="inherit" /> Add {label.toLowerCase()}
      </Button>
    </div>
  );
}

export function AiPlanOrganizer({
  week,
  onAdd,
  disabled,
}: {
  week: string;
  onAdd: (tasks: AiPlanTask[]) => void;
  disabled?: boolean | undefined;
}) {
  const ai = useAsk();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [tasks, setTasks] = useState<AiPlanTask[] | null>(null);
  if (!ai.available) return null;
  const update = (index: number, change: Partial<AiPlanTask>) =>
    setTasks((current) =>
      current ? current.map((task, at) => (at === index ? { ...task, ...change } : task)) : current,
    );
  if (!open)
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <AutoAwesomeOutlined fontSize="inherit" /> Plan with AI
      </Button>
    );
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Plan with AI</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close plan with AI"
          onClick={() => {
            setOpen(false);
            setTasks(null);
          }}
        >
          <CloseOutlined fontSize="small" />
        </Button>
      </div>
      <label className="field-label">
        Tell me what you want to do this week
        <textarea
          className="field-input min-h-24"
          maxLength={5000}
          value={notes}
          disabled={ai.busy}
          onChange={(event) => setNotes(event.target.value)}
        />
      </label>
      <Button
        type="button"
        size="sm"
        title={limitTitle(ai.remaining)}
        disabled={ai.busy || !ai.remaining || notes.trim().length < 3}
        onClick={async () => {
          const result = await ai.run(
            { job: "organize_plan", week, text: notes },
            (reply) => reply.tasks ?? [],
          );
          if (result) setTasks(result);
        }}
      >
        {ai.busy ? "Organising..." : "Organise into tasks"}
      </Button>
      {ai.error && (
        <p role="alert" className="text-xs text-destructive">
          {ai.error}
        </p>
      )}
      {tasks && !tasks.length && (
        <p className="text-sm text-muted-foreground">No new tasks were found in your notes.</p>
      )}
      {tasks?.map((task, index) => (
        <div key={index} className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label={`Suggested task ${index + 1}`}
              className="field-input min-w-48 flex-1 bg-background py-1.5 font-medium"
              value={task.title}
              maxLength={200}
              onChange={(event) => update(index, { title: event.target.value })}
            />
            <select
              aria-label={`Priority for suggested task ${index + 1}`}
              className="field-input w-28 bg-background py-1.5"
              value={task.priority}
              onChange={(event) =>
                update(index, { priority: event.target.value as AiPlanTask["priority"] })
              }
            >
              {["Urgent", "High", "Medium", "Low"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove suggested task ${index + 1}`}
              onClick={() => setTasks(tasks.filter((_, at) => at !== index))}
            >
              <CloseOutlined fontSize="small" />
            </Button>
          </div>
          <EditableList
            items={task.deliverables}
            label="Deliverable"
            onChange={(deliverables) => update(index, { deliverables })}
          />
        </div>
      ))}
      {!!tasks?.length && (
        <Button
          type="button"
          size="sm"
          disabled={!tasks.some((task) => task.title.trim())}
          onClick={() => {
            onAdd(
              tasks
                .filter((task) => task.title.trim())
                .map((task) => ({
                  ...task,
                  deliverables: task.deliverables.filter((item) => item.trim()),
                })),
            );
            setTasks(null);
            setNotes("");
            setOpen(false);
          }}
        >
          Add {tasks.filter((task) => task.title.trim()).length} tasks to my plan
        </Button>
      )}
    </div>
  );
}

export function AiCheck({
  request,
  disabled,
}: {
  request: () => WeeklyAiRequest;
  disabled?: boolean;
}) {
  const ai = useAsk();
  const [issues, setIssues] = useState<string[] | null>(null);
  if (!ai.available) return null;
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        title={limitTitle(ai.remaining)}
        disabled={disabled || ai.busy || !ai.remaining}
        onClick={async () => {
          const result = await ai.run(request(), (reply) => reply.items ?? []);
          if (result) setIssues(result);
        }}
      >
        <AutoAwesomeOutlined fontSize="inherit" />
        {ai.busy ? "Checking..." : "Check with AI"}
      </Button>
      {ai.error && (
        <p role="alert" className="text-xs text-destructive">
          {ai.error}
        </p>
      )}
      {issues && (
        <div className="rounded-lg border bg-muted/40 p-3 text-sm">
          {issues.length ? (
            <ul className="list-disc space-y-1 pl-5">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : (
            <p>Looks ready to submit.</p>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setIssues(null)}
          >
            Close
          </Button>
        </div>
      )}
    </div>
  );
}

export function CeoAiPanel({
  from,
  to,
  department,
  staff,
}: {
  from: string;
  to: string;
  department?: string | undefined;
  staff?: string | undefined;
}) {
  const ai = useAsk();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ title: string; text: string } | null>(null);
  if (!ai.available) return null;
  const scope = {
    from,
    to,
    ...(department ? { department } : {}),
    ...(staff ? { staff } : {}),
  };
  const ask = async (body: WeeklyAiRequest, title: string) => {
    const text = await ai.run(body, (reply) => reply.text ?? "");
    if (text !== undefined) setAnswer({ title, text });
  };
  return (
    <section className="panel" aria-label="Ask AI about team submissions">
      <div className="panelhead">
        <h3>Ask AI about submissions</h3>
        <button
          type="button"
          className="btn primary sm"
          title={limitTitle(ai.remaining)}
          disabled={ai.busy || !ai.remaining}
          onClick={() => void ask({ job: "ceo_summary", ...scope }, "Summary for this period")}
        >
          <AutoAwesomeOutlined fontSize="inherit" /> Summarise this period
        </button>
      </div>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (question.trim().length >= 3)
            void ask({ job: "ceo_ask", ...scope, question: question.trim() }, question.trim());
        }}
      >
        <input
          aria-label="Question about submitted plans and reports"
          className="field-input min-w-56 flex-1"
          placeholder="e.g. Which tasks are blocked and why?"
          maxLength={1000}
          value={question}
          disabled={ai.busy}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button
          type="submit"
          className="btn neutral sm"
          title={limitTitle(ai.remaining)}
          disabled={ai.busy || !ai.remaining || question.trim().length < 3}
        >
          {ai.busy ? "Thinking..." : "Ask"}
        </button>
      </form>
      {ai.error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {ai.error}
        </p>
      )}
      {answer && (
        <div className="mt-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <strong>{answer.title}</strong>
            <button
              type="button"
              className="btn secondary sm"
              aria-label="Close AI answer"
              onClick={() => setAnswer(null)}
            >
              <CloseOutlined fontSize="inherit" />
            </button>
          </div>
          <p className="whitespace-pre-line">{answer.text}</p>
        </div>
      )}
    </section>
  );
}
