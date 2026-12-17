import AudioFileOutlined from "@mui/icons-material/AudioFileOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import Folder from "@mui/icons-material/Folder";
import FolderShared from "@mui/icons-material/FolderShared";
import FolderZipOutlined from "@mui/icons-material/FolderZipOutlined";
import ImageOutlined from "@mui/icons-material/ImageOutlined";
import InsertDriveFileOutlined from "@mui/icons-material/InsertDriveFileOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import MovieOutlined from "@mui/icons-material/MovieOutlined";
import PictureAsPdfOutlined from "@mui/icons-material/PictureAsPdfOutlined";
import SlideshowOutlined from "@mui/icons-material/SlideshowOutlined";
import TableChartOutlined from "@mui/icons-material/TableChartOutlined";
import { cn } from "@/lib/utils";
import { fileKind, type DriveItem } from "./drive-api";

const fileIcons = {
  pdf: { Icon: PictureAsPdfOutlined, cls: "text-red-600 dark:text-red-400" },
  image: { Icon: ImageOutlined, cls: "text-sky-600 dark:text-sky-400" },
  video: { Icon: MovieOutlined, cls: "text-fuchsia-600 dark:text-fuchsia-400" },
  audio: { Icon: AudioFileOutlined, cls: "text-orange-600 dark:text-orange-400" },
  sheet: { Icon: TableChartOutlined, cls: "text-emerald-700 dark:text-emerald-400" },
  slides: { Icon: SlideshowOutlined, cls: "text-amber-600 dark:text-amber-400" },
  archive: { Icon: FolderZipOutlined, cls: "text-stone-600 dark:text-stone-300" },
  doc: { Icon: DescriptionOutlined, cls: "text-blue-600 dark:text-blue-400" },
  file: { Icon: InsertDriveFileOutlined, cls: "text-muted-foreground" },
};

export function ItemIcon({ item, size = 22 }: { item: DriveItem; size?: number }) {
  if (item.kind === "folder") {
    const Icon = item.shared ? FolderShared : Folder;
    return (
      <span className="relative inline-flex shrink-0" style={{ fontSize: size }}>
        <Icon style={{ color: item.color ?? "#5f6b7a" }} className="dark:opacity-90" />
        {item.restricted && (
          <LockOutlined
            className="absolute -right-1 -bottom-1 rounded-full bg-card p-px text-foreground"
            style={{ fontSize: size * 0.55 }}
          />
        )}
      </span>
    );
  }
  const { Icon, cls } = fileIcons[fileKind(item.mime)];
  return <Icon className={cn("shrink-0", cls)} style={{ fontSize: size }} />;
}

export function Initials({ name, className }: { name: string; className?: string }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      title={name}
      className={cn(
        "inline-grid size-7 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-foreground ring-2 ring-card",
        className,
      )}
    >
      {letters || "?"}
    </span>
  );
}

export function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md border bg-muted/60 px-1.5 py-0.5 text-[11px] font-medium text-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusChip({ status }: { status: string | null }) {
  if (!status) return null;
  const tone =
    status === "Approved"
      ? "border-blue-600/30 text-blue-700 dark:text-blue-300"
      : status === "Changes requested"
        ? "border-red-600/30 text-red-700 dark:text-red-300"
        : status === "In review"
          ? "border-amber-600/40 text-amber-800 dark:text-amber-300"
          : "";
  return <Chip className={tone}>{status}</Chip>;
}
