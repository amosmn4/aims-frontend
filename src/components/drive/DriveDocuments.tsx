import { useEffect, useMemo, useRef, useState } from "react";
import AccountTreeOutlined from "@mui/icons-material/AccountTreeOutlined";
import AddOutlined from "@mui/icons-material/AddOutlined";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import BusinessOutlined from "@mui/icons-material/BusinessOutlined";
import ChevronRight from "@mui/icons-material/ChevronRight";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import CreateNewFolderOutlined from "@mui/icons-material/CreateNewFolderOutlined";
import DeleteForeverOutlined from "@mui/icons-material/DeleteForeverOutlined";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import DriveFileMoveOutlined from "@mui/icons-material/DriveFileMoveOutlined";
import DriveFileRenameOutlineOutlined from "@mui/icons-material/DriveFileRenameOutlineOutlined";
import EventBusyOutlined from "@mui/icons-material/EventBusyOutlined";
import FileDownloadOutlined from "@mui/icons-material/FileDownloadOutlined";
import FolderOutlined from "@mui/icons-material/FolderOutlined";
import GavelOutlined from "@mui/icons-material/GavelOutlined";
import GridViewOutlined from "@mui/icons-material/GridViewOutlined";
import GroupsOutlined from "@mui/icons-material/GroupsOutlined";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import LinkOutlined from "@mui/icons-material/LinkOutlined";
import LockOpenOutlined from "@mui/icons-material/LockOpenOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import MoreVert from "@mui/icons-material/MoreVert";
import MoveToInboxOutlined from "@mui/icons-material/MoveToInboxOutlined";
import OpenInNewOutlined from "@mui/icons-material/OpenInNewOutlined";
import PeopleAltOutlined from "@mui/icons-material/PeopleAltOutlined";
import PersonAddAlt1Outlined from "@mui/icons-material/PersonAddAlt1Outlined";
import RateReviewOutlined from "@mui/icons-material/RateReviewOutlined";
import RestoreFromTrashOutlined from "@mui/icons-material/RestoreFromTrashOutlined";
import ScheduleOutlined from "@mui/icons-material/ScheduleOutlined";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import Star from "@mui/icons-material/Star";
import StarBorderOutlined from "@mui/icons-material/StarBorderOutlined";
import UploadFileOutlined from "@mui/icons-material/UploadFileOutlined";
import ViewListOutlined from "@mui/icons-material/ViewListOutlined";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { downloadBlob } from "@/lib/file-storage";
import { useRole } from "@/lib/role";
import { perform, useWorkspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import {
  RANK,
  driveBlob,
  driveCall,
  fileSize,
  json,
  uploadDriveFile,
  useDriveQuery,
  useDriveRefresh,
  when,
  type DriveDetails as Details,
  type DriveFile,
  type DriveFolder,
  type DriveItem,
  type DriveListing,
  type DriveSpace,
} from "./drive-api";
import { DriveDetails } from "./DriveDetails";
import {
  MoveDialog,
  NameDialog,
  RequestFilesDialog,
  ReviewDialog,
  ShareDialog,
} from "./DriveDialogs";
import { DrivePreview } from "./DrivePreview";
import { DriveWork } from "./DriveWork";
import { Chip, Initials, ItemIcon, StatusChip } from "./drive-ui";

export type DriveSearch = {
  space?: string;
  folder?: string;
  view?: string;
  q?: string;
  file?: string | undefined;
};
type Dialog =
  | { kind: "folder" }
  | { kind: "rename"; item: DriveItem }
  | { kind: "share"; id: string }
  | { kind: "move"; item: DriveItem }
  | { kind: "request"; folder: DriveFolder }
  | { kind: "review"; file: DriveFile }
  | null;
type Sort = { key: "name" | "modifiedAt" | "size"; dir: 1 | -1 };

const views = [
  { id: "shared", label: "Shared with me", Icon: PeopleAltOutlined },
  { id: "recent", label: "Recent", Icon: ScheduleOutlined },
  { id: "starred", label: "Starred", Icon: StarBorderOutlined },
  { id: "expiring", label: "Expiring soon", Icon: EventBusyOutlined },
  { id: "work", label: "Reviews and requests", Icon: RateReviewOutlined },
  { id: "trash", label: "Trash", Icon: DeleteOutline },
];
const spaceIcons: Record<string, typeof FolderOutlined> = {
  my: FolderOutlined,
  company: BusinessOutlined,
  dept: GroupsOutlined,
  project: AccountTreeOutlined,
  tenders: GavelOutlined,
};
const stored = <T,>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
};

export function DriveDocuments({
  search,
  go,
}: {
  search: DriveSearch;
  go: (next: DriveSearch) => void;
}) {
  const { me } = useRole();
  const { person } = useWorkspace();
  const refresh = useDriveRefresh();
  const spaces = useDriveQuery<DriveSpace[]>(["spaces"], "/drive/spaces");
  const home = `my:${me.id}`;
  const view = search.q ? "search" : search.view;
  const space = !view && !search.folder ? (search.space ?? home) : search.space;
  const path = search.q
    ? `/drive/search?q=${encodeURIComponent(search.q)}`
    : view === "work"
      ? null
      : view
        ? `/drive/views/${view}`
        : `/drive/browse?${search.folder ? `folder=${search.folder}` : `space=${encodeURIComponent(space!)}`}`;
  const listing = useDriveQuery<DriveListing>(["list", path ?? "work"], path);
  const [layout, setLayout] = useState<"list" | "grid">(() => stored("amsol-drive-layout", "list"));
  const [sort, setSort] = useState<Sort>(() => stored("amsol-drive-sort", { key: "name", dir: 1 }));
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [preview, setPreview] = useState<DriveFile | null>(null);
  const [query, setQuery] = useState(search.q ?? "");
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const data = listing.data;
  const role = view ? "none" : (data?.role ?? "none");
  const canAdd = RANK[role] >= RANK.editor;
  const here = { space: data?.space?.id, folderId: data?.folder?.id ?? null };

  useEffect(() => localStorage.setItem("amsol-drive-layout", JSON.stringify(layout)), [layout]);
  useEffect(() => localStorage.setItem("amsol-drive-sort", JSON.stringify(sort)), [sort]);
  useEffect(() => setQuery(search.q ?? ""), [search.q]);
  useEffect(() => setSelected(null), [path]);
  useEffect(() => {
    if (!search.file) return;
    api<Details>(`/drive/items/${search.file}`)
      .then((details) => details.item.kind === "file" && setPreview(details.item))
      .catch((error: unknown) =>
        perform(() => {
          throw error;
        }),
      );
  }, [search.file]);

  const items = useMemo(() => {
    if (!data) return [];
    const order = (a: DriveItem, b: DriveItem) => {
      if (view === "recent") return 0;
      const key = sort.key;
      const left = key === "size" ? (a.kind === "file" ? a.size : 0) : String(a[key]);
      const right = key === "size" ? (b.kind === "file" ? b.size : 0) : String(b[key]);
      return (
        (typeof left === "number"
          ? left - (right as number)
          : left.localeCompare(String(right), undefined, { numeric: true, sensitivity: "base" })) *
        sort.dir
      );
    };
    return [...[...data.folders].sort(order), ...[...data.files].sort(order)];
  }, [data, sort, view]);
  const current = items.find((item) => item.id === selected) ?? null;

  const open = (item: DriveItem) => {
    if (item.trashedAt) return;
    if (item.kind === "folder") go({ folder: item.id });
    else setPreview(item);
  };
  const act = async (action: () => Promise<unknown>, message: string) => {
    if (await perform(async () => void (await action()), message)) await refresh();
  };
  const uploadFiles = async (files: File[]) => {
    if (!files.length) return;
    if (!canAdd) {
      await perform(() => {
        throw new Error("Open a folder you can edit to upload files.");
      });
      return;
    }
    setUploading({ done: 0, total: files.length });
    let failed = 0;
    for (const [index, file] of files.entries()) {
      try {
        await uploadDriveFile(
          file,
          here.folderId ? { folderId: here.folderId } : { space: here.space },
        );
      } catch (error) {
        failed += 1;
        await perform(() => {
          throw new Error(
            `${file.name}: ${error instanceof Error ? error.message : "upload failed"}`,
          );
        });
      }
      setUploading({ done: index + 1, total: files.length });
    }
    setUploading(null);
    await refresh();
    if (files.length - failed)
      await perform(
        () => undefined,
        files.length - failed > 1 ? `${files.length - failed} files uploaded` : "File uploaded",
      );
  };
  const download = (file: DriveFile) =>
    perform(async () => downloadBlob(await driveBlob(file.id), file.name), "Download started");
  const copyLink = (item: DriveItem) =>
    perform(
      () =>
        navigator.clipboard.writeText(
          `${window.location.origin}/documents?${item.kind === "folder" ? "folder" : "file"}=${item.id}`,
        ),
      "Link copied. Only people with access can open it.",
    );

  const menu = (item: DriveItem) => {
    const rank = RANK[item.role];
    const file = item.kind === "file" ? item : null;
    const lockedByOther = !!file?.lockedBy && file.lockedBy !== me.id && rank < RANK.manager;
    const canShare = rank >= RANK.manager || (rank >= RANK.editor && (!file || file.editorsShare));
    if (item.trashedAt)
      return (
        <>
          <DropdownMenuItem
            onSelect={() =>
              act(
                () => driveCall(`/items/${item.id}/restore`, json("POST")),
                `Restored ${item.name}`,
              )
            }
          >
            <RestoreFromTrashOutlined /> Restore
          </DropdownMenuItem>
          {rank >= RANK.manager && (
            <DropdownMenuItem
              className="text-destructive"
              onSelect={() => {
                if (window.confirm(`Delete "${item.name}" forever? This cannot be undone.`))
                  void act(() => driveCall(`/items/${item.id}`, json("DELETE")), "Deleted forever");
              }}
            >
              <DeleteForeverOutlined /> Delete forever
            </DropdownMenuItem>
          )}
        </>
      );
    return (
      <>
        <DropdownMenuItem onSelect={() => open(item)}>
          <OpenInNewOutlined /> {file ? "Open preview" : "Open folder"}
        </DropdownMenuItem>
        {file && (file.viewersDownload || rank >= RANK.editor) && (
          <DropdownMenuItem onSelect={() => download(file)}>
            <FileDownloadOutlined /> Download
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setDialog({ kind: "share", id: item.id })}>
          <PersonAddAlt1Outlined /> {canShare ? "Share" : "See who has access"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => copyLink(item)}>
          <LinkOutlined /> Copy link
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {rank >= RANK.editor && !lockedByOther && (
          <DropdownMenuItem onSelect={() => setDialog({ kind: "rename", item })}>
            <DriveFileRenameOutlineOutlined /> Rename
          </DropdownMenuItem>
        )}
        {rank >= RANK.editor && !lockedByOther && (
          <DropdownMenuItem onSelect={() => setDialog({ kind: "move", item })}>
            <DriveFileMoveOutlined /> Move
          </DropdownMenuItem>
        )}
        {file && (file.viewersDownload || rank >= RANK.editor) && (
          <DropdownMenuItem
            onSelect={() =>
              act(() => driveCall(`/items/${item.id}/copy`, json("POST")), "Copy made")
            }
          >
            <ContentCopyOutlined /> Make a copy
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() =>
            act(
              () => driveCall(`/items/${item.id}/star`, json("PUT", { starred: !item.starred })),
              item.starred ? "Removed from starred" : "Added to starred",
            )
          }
        >
          {item.starred ? <Star /> : <StarBorderOutlined />}
          {item.starred ? "Remove star" : "Add star"}
        </DropdownMenuItem>
        {file && rank >= RANK.editor && (!file.lockedBy || !lockedByOther) && (
          <DropdownMenuItem
            onSelect={() =>
              act(
                () => driveCall(`/files/${item.id}/lock`, json("PUT", { locked: !file.lockedBy })),
                file.lockedBy ? "File unlocked" : "File locked. Others cannot change it.",
              )
            }
          >
            {file.lockedBy ? <LockOpenOutlined /> : <LockOutlined />}
            {file.lockedBy ? "Unlock file" : "Lock file"}
          </DropdownMenuItem>
        )}
        {file && rank >= RANK.editor && (
          <DropdownMenuItem onSelect={() => setDialog({ kind: "review", file })}>
            <RateReviewOutlined /> Request review
          </DropdownMenuItem>
        )}
        {item.kind === "folder" && rank >= RANK.editor && (
          <DropdownMenuItem onSelect={() => setDialog({ kind: "request", folder: item })}>
            <MoveToInboxOutlined /> Request files
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => {
            setSelected(item.id);
            setPanel(true);
          }}
        >
          <InfoOutlined /> Details and activity
        </DropdownMenuItem>
        {rank >= RANK.editor && !lockedByOther && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() =>
                act(
                  () => driveCall(`/items/${item.id}/trash`, json("POST")),
                  `Moved ${item.name} to the trash`,
                )
              }
            >
              <DeleteOutline /> Move to trash
            </DropdownMenuItem>
          </>
        )}
      </>
    );
  };

  const title = search.q
    ? `Results for "${search.q}"`
    : view
      ? (views.find((row) => row.id === view)?.label ?? "Documents")
      : (data?.folder?.name ?? data?.space?.name ?? "");
  const spaceGroups = [
    { label: "", rows: spaces.data?.filter((row) => row.kind === "my" || row.kind === "company") },
    { label: "Departments", rows: spaces.data?.filter((row) => row.kind === "dept") },
    { label: "Projects", rows: spaces.data?.filter((row) => row.kind === "project") },
    { label: "", rows: spaces.data?.filter((row) => row.kind === "tenders") },
  ];
  const activeSpace = !view && !search.folder ? space : undefined;
  const navButton = (active: boolean) =>
    cn(
      "flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
      active && "bg-primary/10 font-medium text-primary hover:bg-primary/15 hover:text-primary",
    );

  return (
    <div className="grid gap-5 lg:grid-cols-[232px_minmax(0,1fr)]">
      <input
        ref={upload}
        type="file"
        multiple
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void uploadFiles(files);
        }}
      />
      <aside className="grid content-start gap-4">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-11 w-fit gap-2 rounded-xl px-5 shadow-sm">
              <AddOutlined /> New
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuItem disabled={!canAdd} onSelect={() => setDialog({ kind: "folder" })}>
              <CreateNewFolderOutlined /> New folder
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canAdd} onSelect={() => upload.current?.click()}>
              <UploadFileOutlined /> Upload files
            </DropdownMenuItem>
            {data?.folder && canAdd && (
              <DropdownMenuItem
                onSelect={() => setDialog({ kind: "request", folder: data.folder! })}
              >
                <MoveToInboxOutlined /> Request files here
              </DropdownMenuItem>
            )}
            {!canAdd && (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                Open a space or folder you can edit to add files.
              </p>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <nav aria-label="Document locations" className="hidden gap-3 lg:grid">
          {spaceGroups.map((group, index) =>
            group.rows?.length ? (
              <div key={index} className="grid gap-0.5">
                {group.label && (
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </p>
                )}
                {group.rows.map((row) => {
                  const Icon = spaceIcons[row.kind] ?? FolderOutlined;
                  return (
                    <button
                      key={row.id}
                      className={navButton(
                        activeSpace === row.id || (data?.space?.id === row.id && !!search.folder),
                      )}
                      aria-current={activeSpace === row.id ? "page" : undefined}
                      onClick={() => go({ space: row.id })}
                    >
                      <Icon className="text-[19px]" />
                      <span className="truncate">{row.name}</span>
                    </button>
                  );
                })}
              </div>
            ) : null,
          )}
          <div className="grid gap-0.5 border-t pt-3">
            {views.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={navButton(view === id)}
                aria-current={view === id ? "page" : undefined}
                onClick={() => go({ view: id })}
              >
                <Icon className="text-[19px]" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </nav>
        <select
          aria-label="Document location"
          className="field-input lg:hidden"
          value={
            view && view !== "search" ? `view:${view}` : (activeSpace ?? data?.space?.id ?? "")
          }
          onChange={(event) => {
            const value = event.target.value;
            go(value.startsWith("view:") ? { view: value.slice(5) } : { space: value });
          }}
        >
          {!activeSpace && !view && (
            <option value={data?.space?.id ?? ""}>{data?.space?.name}</option>
          )}
          {spaces.data?.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
          {views.map((row) => (
            <option key={row.id} value={`view:${row.id}`}>
              {row.label}
            </option>
          ))}
        </select>
      </aside>

      <section
        className={cn(
          "grid min-w-0 content-start gap-4",
          panel && (current || data?.folder) && "xl:grid-cols-[minmax(0,1fr)_340px]",
        )}
        onDragOver={(event) => {
          if (!canAdd || !event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
        }}
        onDrop={(event) => {
          if (!canAdd) return;
          event.preventDefault();
          setDragging(false);
          void uploadFiles([...event.dataTransfer.files]);
        }}
      >
        <div className="relative grid min-w-0 content-start gap-4">
          <form
            role="search"
            className="flex items-center gap-2 rounded-xl border bg-card px-3 shadow-sm focus-within:ring-2 focus-within:ring-ring"
            onSubmit={(event) => {
              event.preventDefault();
              go(query.trim() ? { q: query.trim() } : {});
            }}
          >
            <SearchOutlined className="text-[20px] text-muted-foreground" />
            <input
              className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
              placeholder="Search documents, e.g. contract type:pdf owner:me label:finance"
              aria-label="Search documents"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {search.q && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  go({});
                }}
              >
                <CloseOutlined />
              </Button>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <nav
              aria-label="Folder path"
              className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5"
            >
              {!view && data?.space && (
                <button
                  className={cn(
                    "rounded-md px-2 py-1 font-display text-xl font-semibold hover:bg-muted",
                    data.folder && "text-muted-foreground",
                  )}
                  onClick={() => go({ space: data.space!.id })}
                >
                  {data.space.name}
                </button>
              )}
              {!view &&
                data?.path?.map((row) => (
                  <span key={row.id} className="flex min-w-0 items-center">
                    <ChevronRight className="text-muted-foreground" />
                    <button
                      className={cn(
                        "truncate rounded-md px-2 py-1 font-display text-xl font-semibold hover:bg-muted",
                        row.id !== data.folder?.id && "text-muted-foreground",
                      )}
                      onClick={() => go({ folder: row.id })}
                    >
                      {row.name}
                    </button>
                  </span>
                ))}
              {view && <h1 className="px-2 py-1 font-display text-xl font-semibold">{title}</h1>}
              {data?.folder && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Actions for ${data.folder.name}`}
                    >
                      <MoreVert />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60">
                    {menu(data.folder)}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </nav>
            {current && (
              <div className="flex items-center gap-1 rounded-lg border bg-card px-1 py-0.5">
                <span className="max-w-48 truncate px-2 text-sm">{current.name}</span>
                {!current.trashedAt && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Share ${current.name}`}
                    onClick={() => setDialog({ kind: "share", id: current.id })}
                  >
                    <PersonAddAlt1Outlined />
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`More actions for ${current.name}`}
                    >
                      <MoreVert />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-60">
                    {menu(current)}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Clear selection"
                  onClick={() => setSelected(null)}
                >
                  <CloseOutlined />
                </Button>
              </div>
            )}
            {view !== "work" && (
              <div
                className="flex items-center rounded-lg border bg-card p-0.5"
                role="group"
                aria-label="Layout"
              >
                {(["list", "grid"] as const).map((value) => (
                  <Button
                    key={value}
                    size="icon-sm"
                    variant="ghost"
                    aria-label={value === "list" ? "List layout" : "Grid layout"}
                    aria-pressed={layout === value}
                    className={cn(
                      "bg-transparent",
                      layout === value && "bg-primary/10 text-primary",
                    )}
                    onClick={() => setLayout(value)}
                  >
                    {value === "list" ? <ViewListOutlined /> : <GridViewOutlined />}
                  </Button>
                ))}
              </div>
            )}
            {view !== "work" && (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={panel ? "Hide details" : "Show details"}
                aria-pressed={panel}
                className={cn(panel && "bg-primary/10 text-primary")}
                onClick={() => setPanel(!panel)}
              >
                <InfoOutlined />
              </Button>
            )}
          </div>

          {view === "trash" && (
            <p className="rounded-lg border px-3 py-2 text-sm text-muted-foreground">
              Items in the trash stay here until someone with manager access deletes them forever.
            </p>
          )}
          {search.q && (
            <p className="text-xs text-muted-foreground">
              Narrow results with type:pdf, type:sheet, type:folder, owner:me, label:name,
              status:approved, in:space, after:2026-01-01, before:2026-06-30, is:starred, is:locked,
              is:shared or is:expiring.
            </p>
          )}

          {view === "work" ? (
            <DriveWork
              openFolder={(id) => go({ folder: id })}
              openFile={(id) => go({ view: "work", file: id })}
            />
          ) : listing.error ? (
            <div role="alert" className="rounded-xl border bg-card p-6 text-sm">
              <p className="font-medium">{listing.error.message}</p>
              <Button
                size="sm"
                variant="ghost"
                className="mt-3"
                onClick={() => go({ space: home })}
              >
                Go to my files
              </Button>
            </div>
          ) : !data ? (
            <div className="grid gap-2" aria-busy="true">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="h-12 animate-pulse rounded-lg bg-muted/60" />
              ))}
            </div>
          ) : !items.length ? (
            <Empty
              view={view}
              canAdd={canAdd}
              onUpload={() => upload.current?.click()}
              onFolder={() => setDialog({ kind: "folder" })}
            />
          ) : layout === "list" ? (
            <div className="@container overflow-hidden rounded-xl border bg-card">
              <table className="w-full table-fixed text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <SortHead
                      label="Name"
                      k="name"
                      sort={sort}
                      setSort={setSort}
                      className="w-auto pl-4"
                    />
                    <th className="hidden w-40 px-3 py-2.5 font-medium @2xl:table-cell">
                      {view === "trash" ? "Trashed" : "Owner"}
                    </th>
                    <SortHead
                      label={view === "recent" ? "Opened" : "Modified"}
                      k="modifiedAt"
                      sort={sort}
                      setSort={setSort}
                      className="hidden w-32 @lg:table-cell"
                    />
                    <SortHead
                      label="Size"
                      k="size"
                      sort={sort}
                      setSort={setSort}
                      className="hidden w-24 @3xl:table-cell"
                    />
                    <th className="w-12" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr
                      key={item.id}
                      tabIndex={0}
                      aria-selected={selected === item.id}
                      className={cn(
                        "cursor-default border-b last:border-0 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none",
                        selected === item.id && "bg-primary/10 hover:bg-primary/10",
                      )}
                      onClick={() => setSelected(item.id)}
                      onDoubleClick={() => open(item)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") open(item);
                        if (event.key === " ") {
                          event.preventDefault();
                          setSelected(item.id);
                        }
                      }}
                    >
                      <td className="py-2 pr-3 pl-4">
                        <span className="flex min-w-0 items-center gap-3">
                          <ItemIcon item={item} />
                          <span className="min-w-0">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-medium">{item.name}</span>
                              {item.starred && (
                                <Star className="shrink-0 text-[15px] text-amber-500" />
                              )}
                              {item.kind === "file" && item.lockedBy && (
                                <LockOutlined
                                  className="shrink-0 text-[15px] text-muted-foreground"
                                  titleAccess="Locked"
                                />
                              )}
                            </span>
                            <Badges
                              item={item}
                              location={view ? spaceName(item, spaces.data) : undefined}
                            />
                          </span>
                        </span>
                      </td>
                      <td className="hidden truncate px-3 py-2 text-muted-foreground @2xl:table-cell">
                        {view === "trash"
                          ? when(item.trashedAt)
                          : item.owner === me.id
                            ? "me"
                            : person(item.owner).name}
                      </td>
                      <td className="hidden truncate px-3 py-2 text-muted-foreground @lg:table-cell">
                        {when(
                          item.kind === "file" && item.openedAt ? item.openedAt : item.modifiedAt,
                        )}
                      </td>
                      <td className="hidden px-3 py-2 text-muted-foreground @3xl:table-cell">
                        {item.kind === "file" ? fileSize(item.size) : ""}
                      </td>
                      <td className="pr-2">
                        <ItemMenu item={item}>{menu(item)}</ItemMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid gap-5">
              {(["folder", "file"] as const).map((kind) =>
                items.some((item) => item.kind === kind) ? (
                  <section key={kind} className="grid gap-2">
                    <h2 className="text-sm font-medium text-muted-foreground">
                      {kind === "folder" ? "Folders" : "Files"}
                    </h2>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] gap-3">
                      {items
                        .filter((item) => item.kind === kind)
                        .map((item) => (
                          <div
                            key={item.id}
                            tabIndex={0}
                            role="button"
                            aria-pressed={selected === item.id}
                            onClick={() => setSelected(item.id)}
                            onDoubleClick={() => open(item)}
                            onKeyDown={(event) => event.key === "Enter" && open(item)}
                            className={cn(
                              "group grid min-w-0 content-start gap-2 rounded-xl border bg-card p-2.5 text-sm hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              selected === item.id &&
                                "border-primary/50 bg-primary/10 hover:bg-primary/10",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <ItemIcon item={item} size={20} />
                              <span className="min-w-0 flex-1 truncate font-medium">
                                {item.name}
                              </span>
                              <ItemMenu item={item}>{menu(item)}</ItemMenu>
                            </div>
                            {item.kind === "file" && (
                              <div className="grid h-24 place-items-center rounded-lg bg-muted/50">
                                <ItemIcon item={item} size={44} />
                              </div>
                            )}
                            <span className="flex items-center gap-2 text-xs text-muted-foreground">
                              <Initials
                                name={person(item.owner).name}
                                className="size-5 text-[9px] ring-0"
                              />
                              <span className="truncate">
                                {when(item.modifiedAt)}
                                {item.kind === "file" ? `, ${fileSize(item.size)}` : ""}
                              </span>
                            </span>
                          </div>
                        ))}
                    </div>
                  </section>
                ) : null,
              )}
            </div>
          )}

          {dragging && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl border-2 border-dashed border-primary bg-background/85 text-sm font-medium">
              Drop files to upload to {title}
            </div>
          )}
          {uploading && (
            <div
              role="status"
              className="fixed right-4 bottom-4 z-40 w-72 rounded-xl border bg-card p-4 text-sm shadow-lg"
            >
              <p className="font-medium">
                Uploading {uploading.done} of {uploading.total}
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-muted">
                <div
                  className="h-1.5 rounded-full bg-primary transition-all"
                  style={{ width: `${(uploading.done / uploading.total) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
        {panel && (current ?? data?.folder) && (
          <DriveDetails
            id={(current ?? data!.folder!).id}
            onClose={() => setPanel(false)}
            onShare={() => setDialog({ kind: "share", id: (current ?? data!.folder!).id })}
            className="fixed inset-y-0 right-0 z-40 w-[min(340px,100vw)] shadow-xl xl:sticky xl:top-4 xl:z-auto xl:h-[calc(100vh-8rem)] xl:w-auto xl:rounded-xl xl:border xl:shadow-none"
          />
        )}
        {panel && view !== "work" && !current && !data?.folder && (
          <p className="hidden text-sm text-muted-foreground xl:block">
            Select an item to see its details.
          </p>
        )}
      </section>

      {dialog?.kind === "folder" && (
        <NameDialog
          title="New folder"
          color={null}
          submit={(name, color) =>
            driveCall(
              "/folders",
              json("POST", {
                name,
                color,
                ...(here.folderId ? { parentId: here.folderId } : { space: here.space }),
              }),
            )
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "rename" && (
        <NameDialog
          title={`Rename ${dialog.item.kind}`}
          initial={dialog.item.name}
          color={dialog.item.kind === "folder" ? dialog.item.color : undefined}
          submit={(name, color) =>
            driveCall(
              `/items/${dialog.item.id}`,
              json("PATCH", dialog.item.kind === "folder" ? { name, color } : { name }),
            )
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "share" && <ShareDialog id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === "move" && (
        <MoveDialog
          item={dialog.item}
          startSpace={dialog.item.space}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "request" && (
        <RequestFilesDialog folder={dialog.folder} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "review" && (
        <ReviewDialog file={dialog.file} onClose={() => setDialog(null)} />
      )}
      {preview && (
        <DrivePreview
          file={preview}
          onShare={() => setDialog({ kind: "share", id: preview.id })}
          onClose={() => {
            setPreview(null);
            if (search.file) go({ ...search, file: undefined });
          }}
        />
      )}
    </div>
  );
}

function spaceName(item: DriveItem, spaces: DriveSpace[] | undefined) {
  return spaces?.find((row) => row.id === item.space)?.name;
}

function Badges({ item, location }: { item: DriveItem; location?: string | undefined }) {
  const file = item.kind === "file" ? item : null;
  const expiring =
    file?.expiresAt && new Date(file.expiresAt).getTime() < Date.now() + 60 * 86400000;
  if (!location && !file?.status && !file?.labels.length && !expiring) return null;
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-1">
      {location && <span className="text-xs text-muted-foreground">{location}</span>}
      <StatusChip status={file?.status ?? null} />
      {file?.labels.slice(0, 3).map((label) => (
        <Chip key={label}>{label}</Chip>
      ))}
      {expiring && (
        <Chip
          className={cn(
            new Date(file.expiresAt!).getTime() < Date.now()
              ? "border-red-600/40 text-red-700 dark:text-red-300"
              : "border-amber-600/40 text-amber-800 dark:text-amber-300",
          )}
        >
          {new Date(file.expiresAt!).getTime() < Date.now() ? "Expired" : "Expires"}{" "}
          {file.expiresAt!.slice(0, 10)}
        </Chip>
      )}
    </span>
  );
}

function ItemMenu({ item, children }: { item: DriveItem; children: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          className="bg-transparent"
          aria-label={`Actions for ${item.name}`}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <MoreVert />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60"
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SortHead({
  label,
  k,
  sort,
  setSort,
  className,
}: {
  label: string;
  k: Sort["key"];
  sort: Sort;
  setSort: (value: Sort) => void;
  className?: string;
}) {
  const active = sort.key === k;
  return (
    <th
      className={cn("px-3 py-2.5 font-medium", className)}
      aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
    >
      <button
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => setSort({ key: k, dir: active ? (sort.dir === 1 ? -1 : 1) : 1 })}
      >
        {label}
        {active &&
          (sort.dir === 1 ? (
            <ArrowUpward className="text-[14px]" />
          ) : (
            <ArrowDownward className="text-[14px]" />
          ))}
      </button>
    </th>
  );
}

function Empty({
  view,
  canAdd,
  onUpload,
  onFolder,
}: {
  view?: string | undefined;
  canAdd: boolean;
  onUpload: () => void;
  onFolder: () => void;
}) {
  const text: Record<string, string> = {
    shared: "Files and folders people share with you directly appear here.",
    recent: "Files you open or change appear here.",
    starred: "Star files and folders to find them quickly.",
    expiring: "Nothing expires in the next 60 days.",
    trash: "The trash is empty.",
    search: "No documents match. Check the spelling or remove a filter.",
  };
  return (
    <div className="grid justify-items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-14 text-center">
      <FolderOutlined className="text-[44px] text-muted-foreground" />
      <p className="max-w-sm text-sm text-muted-foreground">
        {view
          ? text[view]
          : canAdd
            ? "This folder is empty. Drop files here, or use the buttons below."
            : "This folder is empty."}
      </p>
      {!view && canAdd && (
        <div className="flex gap-2">
          <Button size="sm" onClick={onUpload}>
            <UploadFileOutlined /> Upload files
          </Button>
          <Button size="sm" variant="ghost" onClick={onFolder}>
            <CreateNewFolderOutlined /> New folder
          </Button>
        </div>
      )}
    </div>
  );
}
