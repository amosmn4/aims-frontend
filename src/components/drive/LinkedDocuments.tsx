import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import CreateNewFolderOutlined from "@mui/icons-material/CreateNewFolderOutlined";
import OpenInNewOutlined from "@mui/icons-material/OpenInNewOutlined";
import UploadFileOutlined from "@mui/icons-material/UploadFileOutlined";
import { Button } from "@/components/ui/button";
import { perform } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import {
  RANK,
  driveCall,
  json,
  uploadDriveFile,
  useDriveQuery,
  useRun,
  when,
  type ClientFolders,
  type DriveFile,
  type DriveFolder,
  type DriveListing,
  type DriveSpace,
} from "./drive-api";
import { ShareDialog } from "./DriveDialogs";
import { DrivePreview } from "./DrivePreview";
import { Chip, ItemIcon, StatusChip } from "./drive-ui";

function Contents({
  folders,
  files,
  onOpen,
}: {
  folders: DriveFolder[];
  files: DriveFile[];
  onOpen: (file: DriveFile) => void;
}) {
  if (!folders.length && !files.length)
    return <p className="py-2 text-sm text-muted-foreground">No files yet.</p>;
  return (
    <ul className="grid gap-0.5">
      {folders.map((folder) => (
        <li key={folder.id}>
          <Link
            to="/documents"
            search={{ folder: folder.id }}
            className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
          >
            <ItemIcon item={folder} size={19} />
            <span className="min-w-0 flex-1 truncate">{folder.name}</span>
          </Link>
        </li>
      ))}
      {files.map((file) => {
        const expiry = file.expiresAt ? new Date(file.expiresAt).getTime() : null;
        const soon = expiry !== null && expiry < Date.now() + (file.remindDays ?? 14) * 86400000;
        return (
          <li key={file.id}>
            <button
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
              onClick={() => onOpen(file)}
            >
              <ItemIcon item={file} size={19} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{file.name}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-1">
                  <StatusChip status={file.status} />
                  {file.expiresAt && (
                    <Chip
                      className={cn(
                        soon &&
                          (expiry! < Date.now()
                            ? "border-red-600/40 text-red-700 dark:text-red-300"
                            : "border-amber-600/40 text-amber-800 dark:text-amber-300"),
                      )}
                    >
                      {expiry! < Date.now() ? "Expired" : "Expires"} {file.expiresAt.slice(0, 10)}
                    </Chip>
                  )}
                </span>
              </span>
              <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                {when(file.modifiedAt)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function useViewer() {
  const [preview, setPreview] = useState<DriveFile | null>(null);
  const [share, setShare] = useState<string | null>(null);
  const overlays = (
    <>
      {preview && (
        <DrivePreview
          file={preview}
          onClose={() => setPreview(null)}
          onShare={() => setShare(preview.id)}
        />
      )}
      {share && <ShareDialog id={share} onClose={() => setShare(null)} />}
    </>
  );
  return { open: setPreview, overlays };
}

function UploadButton({
  where,
  onDone,
}: {
  where: { space?: string; folderId?: string };
  onDone: () => unknown;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        onChange={async (event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (!files.length) return;
          setBusy(true);
          await perform(
            async () => {
              for (const file of files) await uploadDriveFile(file, where);
            },
            files.length > 1 ? `${files.length} files uploaded` : "File uploaded",
          );
          setBusy(false);
          await onDone();
        }}
      />
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => input.current?.click()}>
        <UploadFileOutlined />
        {busy ? "Uploading" : "Upload files"}
      </Button>
    </>
  );
}

export function ProjectDocuments({ projectId }: { projectId: string }) {
  const space = `project:${projectId}`;
  const query = useDriveQuery<DriveListing>(
    ["browse", space, ""],
    `/drive/browse?space=${encodeURIComponent(space)}`,
  );
  const viewer = useViewer();
  if (query.error)
    return <p className="text-sm text-muted-foreground">Project files are not available to you.</p>;
  if (!query.data) return <p className="text-sm text-muted-foreground">Loading</p>;
  return (
    <div className="grid gap-2">
      <Contents folders={query.data.folders} files={query.data.files} onOpen={viewer.open} />
      <div className="flex flex-wrap gap-2 border-t pt-3">
        {RANK[query.data.role ?? "none"] >= RANK.editor && (
          <UploadButton where={{ space }} onDone={() => query.refetch()} />
        )}
        <Button size="sm" variant="ghost" asChild>
          <Link to="/documents" search={{ space }}>
            <OpenInNewOutlined /> Open in Documents
          </Link>
        </Button>
      </div>
      {viewer.overlays}
    </div>
  );
}

export function ClientDocuments({
  clientId,
  clientName,
}: {
  clientId: string;
  clientName: string;
}) {
  const query = useDriveQuery<ClientFolders>(["client", clientId], `/drive/clients/${clientId}`);
  const spaces = useDriveQuery<DriveSpace[]>(["spaces"], "/drive/spaces");
  const writable = spaces.data?.filter((row) => RANK[row.role] >= RANK.editor) ?? [];
  const [space, setSpace] = useState("");
  const { busy, run } = useRun();
  const viewer = useViewer();
  if (query.error) return <p role="alert">{query.error.message}</p>;
  if (!query.data) return <p className="text-sm text-muted-foreground">Loading</p>;
  const target =
    space || writable.find((row) => row.kind === "company")?.id || writable[0]?.id || "";
  return (
    <div className="grid gap-4">
      {query.data.folders.map((entry) => (
        <section key={entry.folder.id} className="rounded-lg border p-3">
          <header className="mb-2 flex flex-wrap items-center gap-2">
            <ItemIcon item={entry.folder} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{entry.folder.name}</span>
              <span className="block text-xs text-muted-foreground">In {entry.space}</span>
            </span>
          </header>
          <Contents folders={entry.folders} files={entry.files} onOpen={viewer.open} />
          <div className="mt-2 flex flex-wrap gap-2 border-t pt-3">
            {RANK[entry.folder.role] >= RANK.editor && (
              <UploadButton where={{ folderId: entry.folder.id }} onDone={() => query.refetch()} />
            )}
            <Button size="sm" variant="ghost" asChild>
              <Link to="/documents" search={{ folder: entry.folder.id }}>
                <OpenInNewOutlined /> Open in Documents
              </Link>
            </Button>
          </div>
        </section>
      ))}
      {query.data.hidden > 0 && (
        <p className="text-sm text-muted-foreground">
          {query.data.hidden === 1 ? "One more folder is" : `${query.data.hidden} more folders are`}{" "}
          linked to this client, but you do not have access.
        </p>
      )}
      {writable.length > 0 && (
        <form
          className="grid gap-2 rounded-lg border border-dashed p-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              await run(
                () =>
                  driveCall(
                    "/folders",
                    json("POST", { name: clientName, space: target, clientId }),
                  ),
                "Client folder created",
              )
            )
              await query.refetch();
          }}
        >
          <span className="text-sm font-medium">
            {query.data.folders.length
              ? "Add another client folder"
              : "Create a folder for this client"}
          </span>
          <span className="text-xs text-muted-foreground">
            Contracts and files kept there appear here. Set expiry dates on contracts to get renewal
            reminders.
          </span>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Where to create the folder"
              className="field-input w-auto min-w-48 flex-1"
              value={target}
              onChange={(event) => setSpace(event.target.value)}
            >
              {writable.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
            <Button size="sm" type="submit" className="h-auto" disabled={busy || !target}>
              <CreateNewFolderOutlined /> Create client folder
            </Button>
          </div>
        </form>
      )}
      {viewer.overlays}
    </div>
  );
}
