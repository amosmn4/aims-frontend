import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { loadWorkspace, perform } from "@/lib/workspace";

export type DriveRole = "viewer" | "commenter" | "editor" | "manager" | "owner";
export type DriveFolder = {
  kind: "folder";
  id: string;
  name: string;
  space: string;
  parentId: string | null;
  owner: string;
  color: string | null;
  restricted: boolean;
  clientId: string | null;
  description: string | null;
  modifiedAt: string;
  modifiedBy: string | null;
  trashedAt: string | null;
  role: DriveRole;
  starred: boolean;
  shared: boolean;
};
export type DriveFile = {
  kind: "file";
  id: string;
  name: string;
  space: string;
  parentId: string | null;
  owner: string;
  mime: string;
  size: number;
  version: number;
  description: string | null;
  labels: string[];
  links: { title: string; url: string }[];
  status: string | null;
  expiresAt: string | null;
  remindDays: number | null;
  remindTo: string[];
  lockedBy: string | null;
  modifiedAt: string;
  modifiedBy: string | null;
  trashedAt: string | null;
  editorsShare: boolean;
  viewersDownload: boolean;
  role: DriveRole;
  starred: boolean;
  shared: boolean;
  openedAt?: string | null;
};
export type DriveItem = DriveFolder | DriveFile;
export type ClientFolders = {
  folders: { folder: DriveFolder; space: string; folders: DriveFolder[]; files: DriveFile[] }[];
  hidden: number;
};
export type DriveSpace = { id: string; kind: string; name: string; role: DriveRole };
export type DriveListing = {
  folders: DriveFolder[];
  files: DriveFile[];
  space?: { id: string; name: string; role: DriveRole | "none" };
  folder?: DriveFolder | null;
  path?: { id: string; name: string }[];
  role?: DriveRole | "none";
};
export type DriveGrant = {
  who: string;
  label: string;
  role: DriveRole;
  until: string | null;
  from: string | null;
};
export type DriveVersion = {
  version: number;
  name: string;
  mime: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
  note: string | null;
  keepForever: boolean;
};
export type DriveComment = {
  id: string;
  author: string;
  text: string;
  resolved: boolean;
  createdAt: string;
};
export type DriveReview = {
  id: string;
  requestedBy: string;
  reviewer: string;
  note: string | null;
  state: "pending" | "approved" | "changes";
  reply: string | null;
  createdAt: string;
  decidedAt: string | null;
};
export type DriveDetails = {
  item: DriveItem;
  role: DriveRole;
  canShare: boolean;
  path: { id: string; name: string }[];
  space: { id: string; name: string };
  spaceAccess: string;
  restrictedBy: string | null;
  grants: DriveGrant[];
  versions: DriveVersion[];
  comments: DriveComment[];
  reviews: DriveReview[];
  activity: {
    id: string;
    action: string;
    at: string;
    by: string;
    detail: Record<string, unknown>;
  }[];
};
export type DriveWork = {
  reviews: {
    id: string;
    documentId: string;
    documentName: string;
    mime: string;
    requestedBy: string;
    reviewer: string;
    mine: boolean;
    note: string | null;
    state: "pending" | "approved" | "changes";
    reply: string | null;
    createdAt: string;
    decidedAt: string | null;
  }[];
  requests: {
    id: string;
    title: string;
    folderId: string;
    folderName: string;
    due: string;
    note: string | null;
    closedAt: string | null;
    requestedBy: string;
    mine: boolean;
    assignees: { id: string; name: string; uploadedAt: string | null }[];
  }[];
};

export const RANK: Record<DriveRole | "none", number> = {
  none: 0,
  viewer: 1,
  commenter: 2,
  editor: 3,
  manager: 4,
  owner: 5,
};
export const ROLE_LABEL: Record<DriveRole, string> = {
  viewer: "Viewer",
  commenter: "Commenter",
  editor: "Editor",
  manager: "Manager",
  owner: "Owner",
};

export function useDriveQuery<T>(key: unknown[], path: string | null) {
  return useQuery({
    queryKey: ["drive", ...key],
    queryFn: () => api<T>(path!),
    enabled: !!path,
  });
}

export function useDriveRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["drive"] });
}

export async function driveCall<T = unknown>(path: string, options: RequestInit = {}) {
  const result = await api<T>(`/drive${path}`, options);
  void loadWorkspace().catch(() => {});
  return result;
}

export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export async function uploadDriveFile(
  file: File,
  where: { space?: string | undefined; folderId?: string | null; requestId?: string },
) {
  if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name} is larger than 25 MB.`);
  const body = new FormData();
  body.append("metadata", JSON.stringify(where));
  body.append("file", file);
  return driveCall<{ id: string }>("/files", { method: "POST", body });
}

export async function driveBlob(id: string, options: { version?: number; inline?: boolean } = {}) {
  const query = new URLSearchParams();
  if (options.version) query.set("version", String(options.version));
  if (options.inline) query.set("inline", "1");
  return api<Blob>(`/drive/files/${id}/content?${query}`, {
    headers: { Accept: "application/octet-stream" },
  });
}

export function fileKind(mime: string) {
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (/sheet|excel|csv/.test(mime)) return "sheet";
  if (/presentation|powerpoint/.test(mime)) return "slides";
  if (/zip|rar|7z|tar|gzip/.test(mime)) return "archive";
  if (/word|opendocument\.text|rtf|msword|text\/plain/.test(mime)) return "doc";
  return "file";
}

export function fileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function when(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days < 1 && date.getDate() === new Date().getDate())
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
  });
}

export const FOLDER_COLORS = [
  "#5f6b7a",
  "#2f6fd1",
  "#0f7c8c",
  "#7a4fd0",
  "#c2410c",
  "#b42318",
  "#a16207",
];

export function useRun() {
  const refresh = useDriveRefresh();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    const ok = await perform(async () => {
      await action();
    }, message);
    setBusy(false);
    if (ok) await refresh();
    return ok;
  };
  return { busy, run };
}
