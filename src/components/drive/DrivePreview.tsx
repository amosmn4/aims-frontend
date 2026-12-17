import { useEffect, useState } from "react";
import ArrowBack from "@mui/icons-material/ArrowBack";
import FileDownloadOutlined from "@mui/icons-material/FileDownloadOutlined";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import PersonAddAlt1Outlined from "@mui/icons-material/PersonAddAlt1Outlined";
import { Button } from "@/components/ui/button";
import { downloadBlob } from "@/lib/file-storage";
import { perform } from "@/lib/workspace";
import { RANK, driveBlob, fileKind, type DriveFile } from "./drive-api";
import { DriveDetails } from "./DriveDetails";
import { ItemIcon } from "./drive-ui";

export function DrivePreview({
  file,
  onClose,
  onShare,
}: {
  file: DriveFile;
  onClose: () => void;
  onShare: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(true);
  const kind = fileKind(file.mime);
  const previewable =
    kind === "pdf" || kind === "image" || file.mime === "text/plain" || file.mime === "text/csv";
  const canDownload = file.viewersDownload || RANK[file.role] >= RANK.editor;
  useEffect(() => {
    let link: string | null = null;
    let live = true;
    setUrl(null);
    setText(null);
    setError("");
    driveBlob(file.id, { inline: true })
      .then(async (blob) => {
        if (!live || !previewable) return;
        if (file.mime.startsWith("text/")) setText((await blob.text()).slice(0, 200000));
        else {
          link = URL.createObjectURL(new Blob([blob], { type: file.mime }));
          setUrl(link);
        }
      })
      .catch(
        (reason: unknown) =>
          live &&
          setError(reason instanceof Error ? reason.message : "This file could not be opened."),
      );
    return () => {
      live = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [file.id, file.version, file.mime, previewable]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${file.name}`}
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      <header className="flex items-center gap-2 border-b bg-card px-3 py-2">
        <Button size="icon-sm" variant="ghost" aria-label="Close preview" onClick={onClose}>
          <ArrowBack />
        </Button>
        <ItemIcon item={file} />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{file.name}</h2>
        <Button size="sm" variant="ghost" onClick={onShare}>
          <PersonAddAlt1Outlined />
          <span className="hidden sm:inline">Share</span>
        </Button>
        {canDownload && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              perform(
                async () => downloadBlob(await driveBlob(file.id), file.name),
                "Download started",
              )
            }
          >
            <FileDownloadOutlined />
            <span className="hidden sm:inline">Download</span>
          </Button>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={panel ? "Hide details" : "Show details"}
          aria-pressed={panel}
          onClick={() => setPanel(!panel)}
        >
          <InfoOutlined />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="grid min-w-0 flex-1 place-items-center overflow-auto bg-muted/40 p-4">
          {error && <p role="alert">{error}</p>}
          {!error && !previewable && (
            <div className="grid max-w-sm justify-items-center gap-3 text-center">
              <ItemIcon item={file} size={64} />
              <p className="font-medium">No preview for this file type</p>
              <p className="text-sm text-muted-foreground">
                {canDownload
                  ? "Download it to open it in the right app."
                  : "The owner turned off downloads for this file."}
              </p>
            </div>
          )}
          {url && kind === "pdf" && (
            <iframe
              title={file.name}
              src={url}
              className="h-full w-full max-w-5xl rounded-md border bg-white"
            />
          )}
          {url && kind === "image" && (
            <img
              src={url}
              alt={file.name}
              className="max-h-full max-w-full rounded-md object-contain shadow"
            />
          )}
          {text !== null && (
            <pre className="h-full w-full max-w-4xl overflow-auto whitespace-pre-wrap rounded-md border bg-card p-5 font-mono text-sm">
              {text}
            </pre>
          )}
          {previewable && !url && text === null && !error && (
            <p className="text-sm text-muted-foreground">Opening</p>
          )}
        </div>
        {panel && (
          <DriveDetails
            id={file.id}
            onClose={() => setPanel(false)}
            onShare={onShare}
            className="hidden w-[340px] shrink-0 md:flex"
          />
        )}
      </div>
    </div>
  );
}
