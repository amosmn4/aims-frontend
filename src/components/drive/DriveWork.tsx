import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRole } from "@/lib/role";
import { cn } from "@/lib/utils";
import {
  driveCall,
  json,
  uploadDriveFile,
  useDriveQuery,
  useRun,
  when,
  type DriveWork as Work,
} from "./drive-api";

export function DriveWork({
  openFile,
  openFolder,
}: {
  openFile: (id: string) => void;
  openFolder: (id: string) => void;
}) {
  const { me } = useRole();
  const query = useDriveQuery<Work>(["work"], "/drive/work");
  const { busy, run } = useRun();
  const input = useRef<HTMLInputElement>(null);
  const [requestId, setRequestId] = useState("");
  const data = query.data;
  if (query.error) return <p role="alert">{query.error.message}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Loading</p>;
  const waiting = data.reviews.filter((row) => row.mine && row.state === "pending");
  const asked = data.reviews.filter((row) => !row.mine);
  const assigned = data.requests.filter((row) => !row.mine && !row.closedAt);
  const sent = data.requests.filter((row) => row.mine);
  return (
    <div className="grid gap-8">
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        onChange={async (event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (!files.length) return;
          await run(
            async () => {
              for (const file of files) await uploadDriveFile(file, { requestId });
            },
            files.length > 1 ? `${files.length} files uploaded` : "File uploaded",
          );
        }}
      />
      <Section title="Waiting for your review" empty="Nothing to review.">
        {waiting.map((row) => (
          <Line
            key={row.id}
            title={row.documentName}
            meta={`${row.requestedBy} asked ${when(row.createdAt)}${row.note ? `: ${row.note}` : ""}`}
            action={
              <Button size="sm" onClick={() => openFile(row.documentId)}>
                Open and review
              </Button>
            }
          />
        ))}
      </Section>
      <Section title="Files waiting for you to upload" empty="No open file requests.">
        {assigned.map((row) => {
          const done = row.assignees.find((item) => item.id === me.id)?.uploadedAt;
          const late = new Date(row.due) < new Date();
          return (
            <Line
              key={row.id}
              title={row.title}
              meta={`From ${row.requestedBy}, into ${row.folderName}. Due ${row.due.slice(0, 10)}${row.note ? `. ${row.note}` : ""}`}
              tone={late && !done ? "late" : undefined}
              action={
                <Button
                  size="sm"
                  variant={done ? "ghost" : "default"}
                  disabled={busy}
                  onClick={() => {
                    setRequestId(row.id);
                    input.current?.click();
                  }}
                >
                  {done ? "Upload more files" : "Upload files"}
                </Button>
              }
            />
          );
        })}
      </Section>
      <Section title="Reviews you asked for" empty="You have not asked for any reviews.">
        {asked.map((row) => (
          <Line
            key={row.id}
            title={row.documentName}
            meta={`${row.reviewer}: ${row.state === "pending" ? "not reviewed yet" : row.state === "approved" ? "approved" : "asked for changes"}${row.reply ? `. "${row.reply}"` : ""}`}
            action={
              <Button size="sm" variant="ghost" onClick={() => openFile(row.documentId)}>
                Open file
              </Button>
            }
          />
        ))}
      </Section>
      <Section title="File requests you sent" empty="You have not requested any files.">
        {sent.map((row) => {
          const count = row.assignees.filter((item) => item.uploadedAt).length;
          return (
            <Line
              key={row.id}
              title={row.title}
              meta={`${count} of ${row.assignees.length} uploaded. ${row.closedAt ? "Closed" : `Due ${row.due.slice(0, 10)}`}. Waiting on ${
                row.assignees
                  .filter((item) => !item.uploadedAt)
                  .map((item) => item.name)
                  .join(", ") || "nobody"
              }`}
              action={
                <span className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => openFolder(row.folderId)}>
                    Open folder
                  </Button>
                  {!row.closedAt && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => driveCall(`/requests/${row.id}/close`, json("POST")),
                          "Request closed",
                        )
                      }
                    >
                      Close request
                    </Button>
                  )}
                </span>
              }
            />
          );
        })}
      </Section>
    </div>
  );
}

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: React.ReactNode[];
}) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <div className="divide-y rounded-xl border bg-card">
        {children.length ? children : <p className="p-4 text-sm text-muted-foreground">{empty}</p>}
      </div>
    </section>
  );
}

function Line({
  title,
  meta,
  action,
  tone,
}: {
  title: string;
  meta: string;
  action: React.ReactNode;
  tone?: "late" | undefined;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span
          className={cn(
            "block text-xs text-muted-foreground",
            tone === "late" && "text-red-700 dark:text-red-300",
          )}
        >
          {tone === "late" ? "Overdue. " : ""}
          {meta}
        </span>
      </span>
      {action}
    </div>
  );
}
