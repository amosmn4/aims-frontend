import { useEffect, useState } from "react";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import FileDownloadOutlined from "@mui/icons-material/FileDownloadOutlined";
import LinkOutlined from "@mui/icons-material/LinkOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import PushPinOutlined from "@mui/icons-material/PushPinOutlined";
import PushPin from "@mui/icons-material/PushPin";
import RestoreOutlined from "@mui/icons-material/RestoreOutlined";
import CheckCircleOutline from "@mui/icons-material/CheckCircleOutline";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/file-storage";
import { useRole } from "@/lib/role";
import { perform, useWorkspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import {
  RANK,
  ROLE_LABEL,
  driveBlob,
  driveCall,
  fileSize,
  json,
  useDriveQuery,
  useRun,
  when,
  type DriveDetails as Details,
  type DriveFile,
} from "./drive-api";
import { Chip, Initials, ItemIcon } from "./drive-ui";

const tabs = ["Details", "Versions", "Comments", "Activity"] as const;
type Tab = (typeof tabs)[number];
const statuses = ["Draft", "In review", "Approved", "Changes requested", "Final"];
const verbs: Record<string, string> = {
  uploaded: "uploaded this",
  folder_created: "created this folder",
  renamed: "renamed this",
  updated: "edited the details",
  moved: "moved this",
  copied: "made this copy",
  trashed: "moved this to the trash",
  restored: "restored this",
  shared: "shared this",
  unshared: "removed access",
  ownership_transferred: "transferred ownership",
  version_uploaded: "uploaded a new version",
  version_restored: "restored an older version",
  locked: "locked this file",
  unlocked: "unlocked this file",
  commented: "commented",
  review_requested: "asked for a review",
  approved: "approved this",
  changes_requested: "asked for changes",
  files_requested: "requested files here",
};

export function DriveDetails({
  id,
  onClose,
  onShare,
  className,
}: {
  id: string;
  onClose: () => void;
  onShare: () => void;
  className?: string;
}) {
  const query = useDriveQuery<Details>(["item", id], `/drive/items/${id}`);
  const [tab, setTab] = useState<Tab>("Details");
  const data = query.data;
  const file = data?.item.kind === "file" ? data.item : null;
  useEffect(() => setTab("Details"), [id]);
  return (
    <aside
      aria-label="Item details"
      className={cn("flex min-h-0 flex-col border-l bg-card", className)}
    >
      <header className="flex items-start gap-3 border-b px-4 py-3">
        {data && <ItemIcon item={data.item} size={26} />}
        <h2 className="min-w-0 flex-1 break-words text-sm font-semibold leading-6">
          {data?.item.name ?? "Loading"}
        </h2>
        <Button size="icon-sm" variant="ghost" aria-label="Close details" onClick={onClose}>
          <CloseOutlined />
        </Button>
      </header>
      {query.error && (
        <p role="alert" className="p-4 text-sm">
          {query.error.message}
        </p>
      )}
      {data && (
        <>
          <div role="tablist" className="flex gap-1 border-b px-2">
            {tabs
              .filter((value) => file || value === "Details" || value === "Activity")
              .map((value) => (
                <button
                  key={value}
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={cn(
                    "border-b-2 border-transparent px-2.5 py-2 text-sm text-muted-foreground hover:text-foreground",
                    tab === value && "border-primary font-medium text-foreground",
                  )}
                >
                  {value}
                  {value === "Comments" && data.comments.some((row) => !row.resolved)
                    ? ` (${data.comments.filter((row) => !row.resolved).length})`
                    : ""}
                </button>
              ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {tab === "Details" && <Info data={data} onShare={onShare} refetch={query.refetch} />}
            {tab === "Versions" && file && (
              <Versions data={data} file={file} refetch={query.refetch} />
            )}
            {tab === "Comments" && file && <Comments data={data} refetch={query.refetch} />}
            {tab === "Activity" && <Activity data={data} />}
          </div>
        </>
      )}
    </aside>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[92px_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Info({
  data,
  onShare,
  refetch,
}: {
  data: Details;
  onShare: () => void;
  refetch: () => unknown;
}) {
  const { person, clients } = useWorkspace();
  const { me } = useRole();
  const { busy, run } = useRun();
  const item = data.item;
  const file = item.kind === "file" ? item : null;
  const editable = RANK[data.role] >= RANK.editor && !item.trashedAt;
  const [description, setDescription] = useState(item.description ?? "");
  const [label, setLabel] = useState("");
  const [link, setLink] = useState({ title: "", url: "" });
  useEffect(() => setDescription(item.description ?? ""), [item.id, item.description]);
  const save = async (patch: Record<string, unknown>, message = "Details saved") => {
    await run(() => driveCall(`/items/${item.id}`, json("PATCH", patch)), message);
    await refetch();
  };
  const people = [
    item.owner,
    ...data.grants
      .filter((grant) => grant.who.startsWith("user:"))
      .map((grant) => grant.who.slice(5)),
  ];
  return (
    <div className="grid gap-5">
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Who has access
        </h3>
        <div className="flex items-center">
          {[...new Set(people)].slice(0, 6).map((id, index) => (
            <Initials key={id} name={person(id).name} className={index ? "-ml-1.5" : ""} />
          ))}
          {data.grants.some((grant) => !grant.who.startsWith("user:")) && (
            <span className="ml-2 text-xs text-muted-foreground">and groups</span>
          )}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {data.restrictedBy ? `Restricted by ${data.restrictedBy}` : data.spaceAccess}
        </p>
        {!item.trashedAt && (
          <Button size="sm" variant="ghost" className="mt-2" onClick={onShare}>
            {data.canShare ? "Manage access" : "See who has access"}
          </Button>
        )}
      </section>
      <dl>
        <Row label="Type">
          {file
            ? file.mime
            : item.kind === "folder" && item.restricted
              ? "Restricted folder"
              : "Folder"}
        </Row>
        {file && <Row label="Size">{fileSize(file.size)}</Row>}
        <Row label="Location">
          {[data.space.name, ...data.path.map((row) => row.name)].join(" / ")}
        </Row>
        <Row label="Owner">{item.owner === me.id ? "me" : person(item.owner).name}</Row>
        <Row label="Modified">
          {when(item.modifiedAt)}
          {item.modifiedBy
            ? ` by ${item.modifiedBy === me.id ? "me" : person(item.modifiedBy).name}`
            : ""}
        </Row>
        {file && <Row label="Version">{file.version}</Row>}
        <Row label="Your access">{ROLE_LABEL[data.role]}</Row>
        {file?.lockedBy && (
          <Row label="Locked">
            <span className="inline-flex items-center gap-1">
              <LockOutlined className="text-[15px]" />
              by {file.lockedBy === me.id ? "you" : person(file.lockedBy).name}
            </span>
          </Row>
        )}
      </dl>
      <label className="field-label">
        Description
        <textarea
          className="field-input min-h-20"
          maxLength={2000}
          disabled={!editable || busy}
          placeholder={editable ? "Add a description" : "No description"}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          onBlur={() =>
            description !== (item.description ?? "") && save({ description: description || null })
          }
        />
      </label>
      {file && (
        <>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Status</span>
            <select
              className="field-input"
              disabled={!editable || busy}
              value={file.status ?? ""}
              onChange={(event) => save({ status: event.target.value || null }, "Status updated")}
            >
              <option value="">No status</option>
              {[...new Set([...statuses, ...(file.status ? [file.status] : [])])].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Labels</span>
            <div className="flex flex-wrap gap-1.5">
              {file.labels.map((value) => (
                <Chip key={value}>
                  {value}
                  {editable && (
                    <button
                      aria-label={`Remove label ${value}`}
                      onClick={() => save({ labels: file.labels.filter((row) => row !== value) })}
                    >
                      <CloseOutlined className="text-[13px]" />
                    </button>
                  )}
                </Chip>
              ))}
              {!file.labels.length && !editable && (
                <span className="text-sm text-muted-foreground">No labels</span>
              )}
            </div>
            {editable && file.labels.length < 10 && (
              <form
                className="flex gap-2"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (!label.trim() || file.labels.includes(label.trim())) return;
                  await save({ labels: [...file.labels, label.trim()] }, "Label added");
                  setLabel("");
                }}
              >
                <input
                  className="field-input"
                  maxLength={30}
                  placeholder="Contract, Invoice, Q1"
                  aria-label="New label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                />
                <Button size="sm" type="submit" variant="ghost" className="h-auto">
                  Add label
                </Button>
              </form>
            )}
          </div>
          <Expiry file={file} editable={editable} busy={busy} save={save} />
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Related links</span>
            {file.links.map((row) => (
              <div key={row.url} className="flex items-center gap-2 text-sm">
                <LinkOutlined className="text-muted-foreground" />
                <a
                  href={row.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="min-w-0 flex-1 truncate text-primary hover:underline"
                >
                  {row.title}
                </a>
                {editable && (
                  <button
                    aria-label={`Remove link ${row.title}`}
                    onClick={() =>
                      save({ links: file.links.filter((value) => value.url !== row.url) })
                    }
                  >
                    <CloseOutlined className="text-[15px] text-muted-foreground" />
                  </button>
                )}
              </div>
            ))}
            {editable && file.links.length < 10 && (
              <form
                className="grid gap-2"
                onSubmit={async (event) => {
                  event.preventDefault();
                  await save(
                    { links: [...file.links, { title: link.title.trim(), url: link.url.trim() }] },
                    "Link added",
                  );
                  setLink({ title: "", url: "" });
                }}
              >
                <input
                  className="field-input"
                  placeholder="Link title"
                  aria-label="Link title"
                  maxLength={100}
                  value={link.title}
                  onChange={(event) => setLink({ ...link, title: event.target.value })}
                />
                <div className="flex gap-2">
                  <input
                    className="field-input"
                    type="url"
                    placeholder="https://"
                    aria-label="Link address"
                    value={link.url}
                    onChange={(event) => setLink({ ...link, url: event.target.value })}
                  />
                  <Button
                    size="sm"
                    type="submit"
                    variant="ghost"
                    className="h-auto"
                    disabled={!link.title.trim() || !/^https?:\/\//.test(link.url)}
                  >
                    Add link
                  </Button>
                </div>
              </form>
            )}
          </div>
        </>
      )}
      {item.kind === "folder" && (
        <label className="field-label">
          Client
          <select
            className="field-input"
            disabled={!editable || busy}
            value={item.clientId ?? ""}
            onChange={(event) =>
              save(
                { clientId: event.target.value || null },
                event.target.value ? "Folder linked to the client" : "Client link removed",
              )
            }
          >
            <option value="">Not linked to a client</option>
            {clients.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <span className="text-xs font-normal text-muted-foreground">
            Linked folders show on the Clients page.
          </span>
        </label>
      )}
      {item.kind === "folder" && RANK[data.role] >= RANK.manager && !item.trashedAt && (
        <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={item.restricted}
            disabled={busy}
            onChange={(event) =>
              save(
                { restricted: event.target.checked },
                event.target.checked ? "Folder restricted" : "Folder opened to the space",
              )
            }
          />
          <span>
            <span className="block font-medium">Restricted folder</span>
            <span className="text-muted-foreground">
              Only people added to this folder can open it. Space members lose their automatic
              access. Managers keep access.
            </span>
          </span>
        </label>
      )}
      {data.reviews.length > 0 && <Reviews data={data} refetch={refetch} />}
    </div>
  );
}

const leads = [7, 14, 30, 60, 90];

function Expiry({
  file,
  editable,
  busy,
  save,
}: {
  file: DriveFile;
  editable: boolean;
  busy: boolean;
  save: (patch: Record<string, unknown>, message?: string) => Promise<void>;
}) {
  const { people, person } = useWorkspace();
  const { me } = useRole();
  const remind = file.remindTo.length ? file.remindTo : [file.owner];
  const days = file.remindDays ?? 14;
  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <label className="field-label">
        Expires
        <input
          type="date"
          className="field-input"
          disabled={!editable || busy}
          value={file.expiresAt?.slice(0, 10) ?? ""}
          onChange={(event) => save({ expiresAt: event.target.value || null }, "Expiry date saved")}
        />
      </label>
      {file.expiresAt && (
        <>
          <label className="field-label">
            Remind
            <select
              className="field-input"
              disabled={!editable || busy}
              value={days}
              onChange={(event) =>
                save({ remindDays: Number(event.target.value) }, "Reminder updated")
              }
            >
              {leads.map((value) => (
                <option key={value} value={value}>
                  {value === 14 ? "2 weeks" : value === 7 ? "1 week" : `${value} days`} before
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Who to remind</span>
            <div className="flex flex-wrap gap-1.5">
              {remind.map((id) => (
                <Chip key={id}>
                  {id === me.id ? "Me" : person(id).name}
                  {editable && file.remindTo.length > 0 && (
                    <button
                      aria-label={`Stop reminding ${person(id).name}`}
                      onClick={() =>
                        save(
                          { remindTo: file.remindTo.filter((value) => value !== id) },
                          "Reminder updated",
                        )
                      }
                    >
                      <CloseOutlined className="text-[13px]" />
                    </button>
                  )}
                </Chip>
              ))}
            </div>
            {editable && (
              <select
                className="field-input"
                aria-label="Add someone to remind"
                disabled={busy}
                value=""
                onChange={(event) =>
                  event.target.value &&
                  save(
                    { remindTo: [...new Set([...remind, event.target.value])] },
                    "Reminder updated",
                  )
                }
              >
                <option value="">Add someone to remind</option>
                {people
                  .filter((row) => !remind.includes(row.id))
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.id === me.id ? `${row.name} (me)` : row.name}
                    </option>
                  ))}
              </select>
            )}
            <span className="text-xs text-muted-foreground">
              Reminders go to the notification bell, then again on the expiry date. People must have
              access to the file.
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function Reviews({ data, refetch }: { data: Details; refetch: () => unknown }) {
  const { me } = useRole();
  const { person } = useWorkspace();
  const { busy, run } = useRun();
  const [reply, setReply] = useState("");
  return (
    <section className="grid gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Reviews
      </h3>
      {data.reviews.map((row) => (
        <div key={row.id} className="rounded-lg border p-3 text-sm">
          <p>
            <span className="font-medium">{person(row.reviewer).name}</span>
            {row.state === "pending"
              ? " has not reviewed yet"
              : row.state === "approved"
                ? " approved"
                : " asked for changes"}
          </p>
          <p className="text-xs text-muted-foreground">
            Asked by {person(row.requestedBy).name}, {when(row.createdAt)}
          </p>
          {row.note && <p className="mt-1.5">{row.note}</p>}
          {row.reply && <p className="mt-1.5 border-l-2 pl-2">{row.reply}</p>}
          {row.state === "pending" && row.reviewer === me.id && (
            <div className="mt-2 grid gap-2">
              <textarea
                className="field-input min-h-14"
                placeholder="Reply (optional)"
                aria-label="Reply to the review request"
                maxLength={1000}
                value={reply}
                onChange={(event) => setReply(event.target.value)}
              />
              <div className="flex gap-2">
                {(["approved", "changes"] as const).map((state) => (
                  <Button
                    key={state}
                    size="sm"
                    variant={state === "approved" ? "default" : "ghost"}
                    disabled={busy}
                    onClick={async () => {
                      await run(
                        () =>
                          driveCall(
                            `/reviews/${row.id}/decision`,
                            json("POST", {
                              state,
                              ...(reply.trim() ? { reply: reply.trim() } : {}),
                            }),
                          ),
                        state === "approved" ? "Approved" : "Changes requested",
                      );
                      setReply("");
                      await refetch();
                    }}
                  >
                    {state === "approved" ? "Approve" : "Ask for changes"}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function Versions({
  data,
  file,
  refetch,
}: {
  data: Details;
  file: DriveFile;
  refetch: () => unknown;
}) {
  const { person } = useWorkspace();
  const { me } = useRole();
  const { busy, run } = useRun();
  const [note, setNote] = useState("");
  const editable = RANK[data.role] >= RANK.editor && !file.trashedAt;
  const lockedByOther =
    !!file.lockedBy && file.lockedBy !== me.id && RANK[data.role] < RANK.manager;
  const canDownload = file.viewersDownload || RANK[data.role] >= RANK.editor;
  return (
    <div className="grid gap-4">
      {editable && (
        <div className="grid gap-2 rounded-lg border p-3">
          <span className="text-sm font-medium">Upload a new version</span>
          <input
            className="field-input"
            placeholder="What changed? (optional)"
            aria-label="What changed"
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <label
            className={cn(
              "inline-flex w-fit cursor-pointer items-center rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground",
              (busy || lockedByOther) && "pointer-events-none opacity-50",
            )}
          >
            Choose file
            <input
              type="file"
              className="sr-only"
              disabled={busy || lockedByOther}
              onChange={async (event) => {
                const chosen = event.target.files?.[0];
                event.target.value = "";
                if (!chosen) return;
                await run(async () => {
                  if (chosen.size > 25 * 1024 * 1024) throw new Error("Choose a file up to 25 MB.");
                  const body = new FormData();
                  body.append("file", chosen);
                  if (note.trim()) body.append("note", note.trim());
                  await driveCall(`/files/${file.id}/versions`, { method: "POST", body });
                }, "New version uploaded");
                setNote("");
                await refetch();
              }}
            />
          </label>
          {lockedByOther && (
            <p className="text-xs text-muted-foreground">
              Locked by {person(file.lockedBy!).name}. Ask them to unlock it first.
            </p>
          )}
        </div>
      )}
      <ol className="grid gap-2">
        {data.versions.map((row, index) => (
          <li key={row.version} className="rounded-lg border p-3 text-sm">
            <div className="flex items-start gap-2">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  Version {row.version}
                  {index === 0 && <span className="ml-1.5 text-xs text-primary">Current</span>}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {when(row.createdAt)} by {person(row.uploadedBy).name}, {fileSize(row.size)}
                </span>
              </span>
              {editable && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={row.keepForever ? "Stop keeping forever" : "Keep forever"}
                  title={row.keepForever ? "Kept forever" : "Keep forever"}
                  disabled={busy}
                  onClick={async () => {
                    await run(
                      () =>
                        driveCall(
                          `/files/${file.id}/versions/${row.version}`,
                          json("PATCH", { keepForever: !row.keepForever }),
                        ),
                      row.keepForever ? "Version can be cleaned up" : "Version kept forever",
                    );
                    await refetch();
                  }}
                >
                  {row.keepForever ? <PushPin /> : <PushPinOutlined />}
                </Button>
              )}
              {canDownload && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Download version ${row.version}`}
                  onClick={() =>
                    perform(async () => {
                      downloadBlob(await driveBlob(file.id, { version: row.version }), row.name);
                    }, "Download started")
                  }
                >
                  <FileDownloadOutlined />
                </Button>
              )}
              {editable && index > 0 && !lockedByOther && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Restore version ${row.version}`}
                  title="Restore this version"
                  disabled={busy}
                  onClick={async () => {
                    await run(
                      () =>
                        driveCall(
                          `/files/${file.id}/versions/${row.version}/restore`,
                          json("POST"),
                        ),
                      `Version ${row.version} restored`,
                    );
                    await refetch();
                  }}
                >
                  <RestoreOutlined />
                </Button>
              )}
            </div>
            {row.note && <p className="mt-1.5">{row.note}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Comments({ data, refetch }: { data: Details; refetch: () => unknown }) {
  const { person } = useWorkspace();
  const { me } = useRole();
  const { busy, run } = useRun();
  const [text, setText] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const canComment = RANK[data.role] >= RANK.commenter && !data.item.trashedAt;
  const list = data.comments.filter((row) => showResolved || !row.resolved);
  return (
    <div className="grid gap-3">
      {canComment && (
        <form
          className="grid gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            await run(
              () =>
                driveCall(`/files/${data.item.id}/comments`, json("POST", { text: text.trim() })),
              "Comment added",
            );
            setText("");
            await refetch();
          }}
        >
          <textarea
            className="field-input min-h-16"
            placeholder="Add a comment"
            aria-label="Add a comment"
            maxLength={2000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <Button size="sm" type="submit" className="w-fit" disabled={busy || !text.trim()}>
            Comment
          </Button>
        </form>
      )}
      {data.comments.some((row) => row.resolved) && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(event) => setShowResolved(event.target.checked)}
          />
          Show resolved comments
        </label>
      )}
      {list.map((row) => (
        <article
          key={row.id}
          className={cn("rounded-lg border p-3 text-sm", row.resolved && "opacity-60")}
        >
          <header className="mb-1 flex items-center gap-2">
            <Initials name={person(row.author).name} className="size-6 text-[10px]" />
            <span className="flex-1 truncate font-medium">{person(row.author).name}</span>
            <span className="text-xs text-muted-foreground">{when(row.createdAt)}</span>
          </header>
          <p className="whitespace-pre-wrap">{row.text}</p>
          {canComment && (
            <div className="mt-2 flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7"
                disabled={busy}
                onClick={async () => {
                  await run(
                    () =>
                      driveCall(`/comments/${row.id}`, json("PATCH", { resolved: !row.resolved })),
                    row.resolved ? "Comment reopened" : "Comment resolved",
                  );
                  await refetch();
                }}
              >
                <CheckCircleOutline />
                {row.resolved ? "Reopen" : "Resolve"}
              </Button>
              {(row.author === me.id || RANK[data.role] >= RANK.manager) && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7"
                  disabled={busy}
                  onClick={async () => {
                    await run(
                      () => driveCall(`/comments/${row.id}`, json("PATCH", { remove: true })),
                      "Comment deleted",
                    );
                    await refetch();
                  }}
                >
                  <DeleteOutline />
                  Delete comment
                </Button>
              )}
            </div>
          )}
        </article>
      ))}
      {!list.length && <p className="text-sm text-muted-foreground">No comments yet.</p>}
    </div>
  );
}

function Activity({ data }: { data: Details }) {
  return (
    <ol className="grid gap-3">
      {data.activity.map((row) => (
        <li key={row.id} className="flex gap-3 text-sm">
          <Initials name={row.by} className="size-6 text-[10px]" />
          <span className="min-w-0 flex-1">
            <span className="font-medium">{row.by}</span> {verbs[row.action] ?? row.action}
            {typeof row.detail["with"] === "string" && ` with ${row.detail["with"]}`}
            {typeof row.detail["to"] === "string" && ` to ${row.detail["to"]}`}
            {typeof row.detail["name"] === "string" &&
              row.action === "renamed" &&
              ` to "${row.detail["name"]}"`}
            {typeof row.detail["note"] === "string" && (
              <span className="block text-muted-foreground">{row.detail["note"]}</span>
            )}
            <span className="block text-xs text-muted-foreground">{when(row.at)}</span>
          </span>
        </li>
      ))}
      {!data.activity.length && <p className="text-sm text-muted-foreground">No activity yet.</p>}
    </ol>
  );
}
