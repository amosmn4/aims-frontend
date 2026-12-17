import { useMemo, useState } from "react";
import ChevronRight from "@mui/icons-material/ChevronRight";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import Folder from "@mui/icons-material/Folder";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRole } from "@/lib/role";
import { perform, useWorkspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import {
  FOLDER_COLORS,
  RANK,
  ROLE_LABEL,
  driveCall,
  json,
  useDriveQuery,
  useRun,
  type DriveDetails,
  type DriveFile,
  type DriveFolder,
  type DriveItem,
  type DriveListing,
  type DriveRole,
  type DriveSpace,
} from "./drive-api";
import { Initials } from "./drive-ui";

export function NameDialog({
  title,
  initial = "",
  color,
  submit,
  onClose,
}: {
  title: string;
  initial?: string;
  color?: string | null | undefined;
  submit: (name: string, color: string | null) => Promise<unknown>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [shade, setShade] = useState<string | null>(color ?? null);
  const { busy, run } = useRun();
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await run(() => submit(name.trim(), shade), "Saved")) onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <label className="field-label">
            Name
            <input
              autoFocus
              className="field-input"
              value={name}
              maxLength={200}
              onFocus={(event) => {
                const dot = event.target.value.lastIndexOf(".");
                event.target.setSelectionRange(0, dot > 0 ? dot : event.target.value.length);
              }}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {color !== undefined && (
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-sm font-medium">Folder colour</legend>
              <div className="flex flex-wrap gap-2">
                {FOLDER_COLORS.map((value, index) => (
                  <button
                    type="button"
                    key={value}
                    aria-label={index ? `Colour ${value}` : "Default colour"}
                    aria-pressed={(shade ?? FOLDER_COLORS[0]) === value}
                    onClick={() => setShade(index ? value : null)}
                    className={cn(
                      "grid size-8 place-items-center rounded-full border-2 border-transparent",
                      (shade ?? FOLDER_COLORS[0]) === value && "border-foreground",
                    )}
                  >
                    <Folder style={{ color: value, fontSize: 20 }} />
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {initial ? "Save name" : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Target = { who: string; label: string; hint: string };
function useTargets() {
  const { people, departments, projects } = useWorkspace();
  return useMemo<Target[]>(
    () => [
      { who: "company", label: "Everyone at the company", hint: "All staff" },
      ...people.map((row) => ({
        who: `user:${row.id}`,
        label: row.name,
        hint: row.title || "Staff",
      })),
      ...departments.map((row) => ({
        who: `dept:${row.id}`,
        label: `${row.name} department`,
        hint: "Department",
      })),
      ...projects.map((row) => ({
        who: `project:${row.id}`,
        label: `${row.name} team`,
        hint: "Project team",
      })),
    ],
    [people, departments, projects],
  );
}

const shareRoles: DriveRole[] = ["viewer", "commenter", "editor", "manager"];

export function ShareDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { me } = useRole();
  const query = useDriveQuery<DriveDetails>(["item", id], `/drive/items/${id}`);
  const targets = useTargets();
  const { busy, run } = useRun();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Target | null>(null);
  const [role, setRole] = useState<DriveRole>("viewer");
  const [until, setUntil] = useState("");
  const [message, setMessage] = useState("");
  const details = query.data;
  const own = details?.grants.filter((grant) => !grant.from) ?? [];
  const inherited = details?.grants.filter((grant) => grant.from) ?? [];
  const max = Math.min(RANK[details?.role ?? "viewer"], RANK.manager);
  const matches = text
    ? targets
        .filter(
          (target) =>
            target.label.toLowerCase().includes(text.toLowerCase()) &&
            target.who !== `user:${details?.item.owner}` &&
            !own.some((grant) => grant.who === target.who),
        )
        .slice(0, 8)
    : [];
  const owner = details && targets.find((target) => target.who === `user:${details.item.owner}`);
  const isOwner = details?.item.owner === me.id;
  const file = details?.item.kind === "file" ? details.item : null;
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">
            Share {details ? `"${details.item.name}"` : ""}
          </DialogTitle>
          <DialogDescription>
            People keep the strongest access they get from this item, its folders or its space.
          </DialogDescription>
        </DialogHeader>
        {query.error && <p role="alert">{query.error.message}</p>}
        {details && !details.canShare && (
          <p className="rounded-lg border px-3 py-2 text-sm text-muted-foreground">
            You can see who has access, but only the owner or a manager can change it.
          </p>
        )}
        {details?.canShare && (
          <form
            className="grid gap-3"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!picked) return;
              if (
                await run(
                  () =>
                    driveCall(
                      `/items/${id}/grants`,
                      json("PUT", {
                        who: picked.who,
                        role,
                        until: until || null,
                        ...(message.trim() ? { message: message.trim() } : {}),
                      }),
                    ),
                  `Shared with ${picked.label}`,
                )
              ) {
                setPicked(null);
                setText("");
                setMessage("");
                setUntil("");
                await query.refetch();
              }
            }}
          >
            <div className="relative">
              {picked ? (
                <div className="flex items-center gap-2 rounded-lg border bg-background px-2 py-1.5">
                  <Initials name={picked.label} />
                  <span className="min-w-0 flex-1 truncate text-sm">{picked.label}</span>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Choose someone else"
                    onClick={() => setPicked(null)}
                  >
                    <CloseOutlined />
                  </Button>
                </div>
              ) : (
                <input
                  className="field-input"
                  placeholder="Add people, departments or project teams"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  aria-label="Add people, departments or project teams"
                />
              )}
              {!picked && matches.length > 0 && (
                <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg">
                  {matches.map((target) => (
                    <li key={target.who}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                        onClick={() => setPicked(target)}
                      >
                        <Initials name={target.label} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{target.label}</span>
                          <span className="block text-xs text-muted-foreground">{target.hint}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {picked && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field-label">
                    Access
                    <select
                      className="field-input"
                      value={role}
                      onChange={(event) => setRole(event.target.value as DriveRole)}
                    >
                      {shareRoles
                        .filter((value) => RANK[value] <= max)
                        .map((value) => (
                          <option key={value} value={value}>
                            {ROLE_LABEL[value]}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field-label">
                    Access ends (optional)
                    <input
                      type="date"
                      className="field-input"
                      value={until}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(event) => setUntil(event.target.value)}
                    />
                  </label>
                </div>
                {picked.who.startsWith("user:") && (
                  <label className="field-label">
                    Message (optional)
                    <textarea
                      className="field-input min-h-16"
                      maxLength={500}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                    />
                  </label>
                )}
                <div className="flex justify-end">
                  <Button type="submit" disabled={busy}>
                    Share
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
        {details && (
          <div className="grid gap-1">
            <h3 className="mt-2 text-sm font-semibold">People with access</h3>
            {owner && (
              <AccessRow label={owner.label} hint="Owner">
                <span className="text-sm text-muted-foreground">Owner</span>
              </AccessRow>
            )}
            {own.map((grant) => (
              <AccessRow
                key={grant.who}
                label={grant.label}
                hint={grant.until ? `Until ${grant.until.slice(0, 10)}` : undefined}
              >
                {details.canShare ? (
                  <select
                    aria-label={`Access for ${grant.label}`}
                    className="field-input w-auto py-1"
                    value={grant.role}
                    disabled={busy}
                    onChange={async (event) => {
                      const value = event.target.value;
                      if (value === "remove")
                        await run(
                          () =>
                            driveCall(
                              `/items/${id}/grants/${encodeURIComponent(grant.who)}`,
                              json("DELETE"),
                            ),
                          `Removed ${grant.label}`,
                        );
                      else if (value === "owner")
                        await run(
                          () =>
                            driveCall(
                              `/items/${id}/owner`,
                              json("POST", { owner: grant.who.slice(5) }),
                            ),
                          `${grant.label} is now the owner`,
                        );
                      else
                        await run(
                          () =>
                            driveCall(
                              `/items/${id}/grants`,
                              json("PUT", {
                                who: grant.who,
                                role: value,
                                until: grant.until?.slice(0, 10) ?? null,
                              }),
                            ),
                          "Access updated",
                        );
                      await query.refetch();
                    }}
                  >
                    {shareRoles
                      .filter((value) => RANK[value] <= max || value === grant.role)
                      .map((value) => (
                        <option key={value} value={value}>
                          {ROLE_LABEL[value]}
                        </option>
                      ))}
                    {isOwner &&
                      grant.who.startsWith("user:") &&
                      RANK[grant.role] >= RANK.editor && <option value="owner">Make owner</option>}
                    <option value="remove">Remove access</option>
                  </select>
                ) : (
                  <span className="text-sm text-muted-foreground">{ROLE_LABEL[grant.role]}</span>
                )}
              </AccessRow>
            ))}
            {inherited.map((grant) => (
              <AccessRow
                key={`${grant.from}-${grant.who}`}
                label={grant.label}
                hint={`From folder ${grant.from}`}
              >
                <span className="text-sm text-muted-foreground">{ROLE_LABEL[grant.role]}</span>
              </AccessRow>
            ))}
            <h3 className="mt-4 text-sm font-semibold">General access</h3>
            <p className="text-sm text-muted-foreground">
              {details.restrictedBy
                ? `Restricted by the folder ${details.restrictedBy}. Only people added here, or to that folder, can open it. Space managers keep access.`
                : `${details.spaceAccess} (${details.space.name}).`}
            </p>
            {file && details.role === "owner" && (
              <FileSettings file={file} refetch={() => query.refetch()} />
            )}
          </div>
        )}
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(
                `${window.location.origin}/documents?${details?.item.kind === "folder" ? "folder" : "file"}=${id}`,
              );
              await perform(() => undefined, "Link copied. Only people with access can open it.");
            }}
          >
            Copy link
          </Button>
          <Button onClick={onClose} disabled={busy}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AccessRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <Initials name={label} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </div>
  );
}

function FileSettings({ file, refetch }: { file: DriveFile; refetch: () => unknown }) {
  const { busy, run } = useRun();
  const toggle = async (key: "editorsShare" | "viewersDownload", value: boolean) => {
    await run(
      () => driveCall(`/items/${file.id}`, json("PATCH", { [key]: value })),
      "Setting saved",
    );
    await refetch();
  };
  return (
    <div className="mt-3 grid gap-2 rounded-lg border p-3 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={file.editorsShare}
          disabled={busy}
          onChange={(event) => toggle("editorsShare", event.target.checked)}
        />
        Editors can share this file and change access
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={file.viewersDownload}
          disabled={busy}
          onChange={(event) => toggle("viewersDownload", event.target.checked)}
        />
        Viewers and commenters can download, print and copy
      </label>
    </div>
  );
}

type MovePreview = {
  gain: { id: string; name: string; role: string }[];
  lose: { id: string; name: string }[];
};

export function MoveDialog({
  item,
  startSpace,
  onClose,
}: {
  item: DriveItem;
  startSpace: string;
  onClose: () => void;
}) {
  const spaces = useDriveQuery<DriveSpace[]>(["spaces"], "/drive/spaces");
  const [space, setSpace] = useState(startSpace);
  const [folder, setFolder] = useState<string | null>(null);
  const [preview, setPreview] = useState<MovePreview | null>(null);
  const listing = useDriveQuery<DriveListing>(
    ["browse", space, folder ?? ""],
    `/drive/browse?space=${encodeURIComponent(space)}${folder ? `&folder=${folder}` : ""}`,
  );
  const { busy, run } = useRun();
  const target = { space, parentId: folder };
  const canDrop =
    RANK[listing.data?.role ?? "none"] >= RANK.editor &&
    !(item.parentId === folder && item.space === space) &&
    folder !== item.id;
  const move = async () => {
    if (await run(() => driveCall(`/items/${item.id}/move`, json("POST", target)), "Moved"))
      onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">Move "{item.name}"</DialogTitle>
          <DialogDescription>Choose a space and folder.</DialogDescription>
        </DialogHeader>
        {preview ? (
          <div className="grid gap-3 text-sm">
            <p className="flex items-start gap-2 rounded-lg border border-amber-600/40 px-3 py-2">
              <WarningAmberOutlined className="mt-0.5 text-amber-700 dark:text-amber-300" />
              Moving this changes who can open it.
            </p>
            {preview.gain.length > 0 && (
              <div>
                <h3 className="font-semibold">Will gain access</h3>
                <p className="text-muted-foreground">
                  {preview.gain.map((row) => `${row.name} (${row.role})`).join(", ")}
                </p>
              </div>
            )}
            {preview.lose.length > 0 && (
              <div>
                <h3 className="font-semibold">Will lose access</h3>
                <p className="text-muted-foreground">
                  {preview.lose.map((row) => row.name).join(", ")}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-3">
            <select
              aria-label="Space"
              className="field-input"
              value={space}
              onChange={(event) => {
                setSpace(event.target.value);
                setFolder(null);
              }}
            >
              {spaces.data
                ?.filter((row) => RANK[row.role] >= RANK.editor || row.id === startSpace)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
            </select>
            <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-sm">
              <button className="hover:underline" onClick={() => setFolder(null)}>
                {listing.data?.space?.name ?? "Top"}
              </button>
              {listing.data?.path?.map((row) => (
                <span key={row.id} className="flex items-center gap-1">
                  <ChevronRight className="text-muted-foreground" />
                  <button className="hover:underline" onClick={() => setFolder(row.id)}>
                    {row.name}
                  </button>
                </span>
              ))}
            </nav>
            <ul className="h-64 overflow-y-auto rounded-lg border p-1">
              {listing.isLoading && <li className="p-3 text-sm text-muted-foreground">Loading</li>}
              {listing.error && <li className="p-3 text-sm">{listing.error.message}</li>}
              {listing.data?.folders.map((row: DriveFolder) => (
                <li key={row.id}>
                  <button
                    disabled={row.id === item.id}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted disabled:opacity-40"
                    onClick={() => setFolder(row.id)}
                  >
                    <Folder style={{ color: row.color ?? "#5f6b7a", fontSize: 20 }} />
                    <span className="flex-1 truncate">{row.name}</span>
                    <ChevronRight className="text-muted-foreground" />
                  </button>
                </li>
              ))}
              {listing.data && !listing.data.folders.length && (
                <li className="p-3 text-sm text-muted-foreground">No folders here.</li>
              )}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => (preview ? setPreview(null) : onClose())}
          >
            {preview ? "Back" : "Cancel"}
          </Button>
          {preview ? (
            <Button disabled={busy} onClick={move}>
              Move anyway
            </Button>
          ) : (
            <Button
              disabled={busy || !canDrop}
              onClick={async () => {
                try {
                  const checked = await api<MovePreview>(
                    `/drive/items/${item.id}/move-preview`,
                    json("POST", target),
                  );
                  if (checked.gain.length || checked.lose.length) setPreview(checked);
                  else await move();
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "This move is not allowed.");
                }
              }}
            >
              Move here
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PeoplePicker({
  value,
  onChange,
  exclude,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  exclude: string;
}) {
  const { people } = useWorkspace();
  const [text, setText] = useState("");
  const list = people.filter(
    (row) => row.id !== exclude && row.name.toLowerCase().includes(text.toLowerCase()),
  );
  return (
    <div className="grid gap-2">
      <input
        className="field-input"
        placeholder="Search staff"
        aria-label="Search staff"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <ul className="max-h-48 overflow-y-auto rounded-lg border p-1">
        {list.map((row) => (
          <li key={row.id}>
            <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
              <input
                type="checkbox"
                checked={value.includes(row.id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked ? [...value, row.id] : value.filter((id) => id !== row.id),
                  )
                }
              />
              <span className="flex-1 truncate">{row.name}</span>
              <span className="truncate text-xs text-muted-foreground">{row.title}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RequestFilesDialog({
  folder,
  onClose,
}: {
  folder: DriveFolder;
  onClose: () => void;
}) {
  const { me } = useRole();
  const { busy, run } = useRun();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [assignees, setAssignees] = useState<string[]>([]);
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              await run(
                () =>
                  driveCall(
                    "/requests",
                    json("POST", {
                      title: title.trim(),
                      folderId: folder.id,
                      due,
                      assignees,
                      ...(note.trim() ? { note: note.trim() } : {}),
                    }),
                  ),
                "File request sent",
              )
            )
              onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>Request files</DialogTitle>
            <DialogDescription>
              Uploads go straight into {folder.name}, even for people who can only view it.
            </DialogDescription>
          </DialogHeader>
          <label className="field-label">
            What do you need?
            <input
              className="field-input"
              required
              maxLength={200}
              value={title}
              placeholder="Signed timesheets for March"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="field-label">
            Due date
            <input
              type="date"
              required
              className="field-input"
              min={new Date().toISOString().slice(0, 10)}
              value={due}
              onChange={(event) => setDue(event.target.value)}
            />
          </label>
          <div className="field-label">
            Who should upload
            <PeoplePicker value={assignees} onChange={setAssignees} exclude={me.id} />
          </div>
          <label className="field-label">
            Note (optional)
            <textarea
              className="field-input min-h-16"
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !title.trim() || !due || !assignees.length}>
              Send request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReviewDialog({ file, onClose }: { file: DriveFile; onClose: () => void }) {
  const { me } = useRole();
  const { people } = useWorkspace();
  const { busy, run } = useRun();
  const [reviewer, setReviewer] = useState("");
  const [note, setNote] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              await run(
                () =>
                  driveCall(
                    `/files/${file.id}/reviews`,
                    json("POST", { reviewer, ...(note.trim() ? { note: note.trim() } : {}) }),
                  ),
                "Review requested",
              )
            )
              onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle className="truncate pr-6">Request review of "{file.name}"</DialogTitle>
            <DialogDescription>
              The reviewer can approve the file or ask for changes. They need access to it first.
            </DialogDescription>
          </DialogHeader>
          <label className="field-label">
            Reviewer
            <select
              required
              className="field-input"
              value={reviewer}
              onChange={(event) => setReviewer(event.target.value)}
            >
              <option value="">Choose a reviewer</option>
              {people
                .filter((row) => row.id !== me.id)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="field-label">
            Note (optional)
            <textarea
              className="field-input min-h-16"
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !reviewer}>
              Request review
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
