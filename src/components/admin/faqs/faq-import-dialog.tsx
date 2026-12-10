"use client";

import { FileUp, Upload } from "lucide-react";
import { useState } from "react";
import { AdminDialogShell } from "@/components/admin/admin-dialog-shell";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/toast";

interface FaqImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export const FaqImportDialog = ({
  open,
  onOpenChange,
  onSuccess,
}: FaqImportDialogProps) => {
  const [files, setFiles] = useState<File[]>([]);
  const [sourceDate, setSourceDate] = useState("");
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [isPending, setIsPending] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [importDone, setImportDone] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    doneFiles: number;
    totalFiles: number;
    percent: number;
    status: string;
    imported: number;
    skipped: number;
    logs: string[];
  } | null>(null);

  const handleCloseModal = (nextOpen: boolean) => {
    if (!nextOpen) {
      setImportProgress(null);
      setImportDone(false);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (importDone) {
      handleCloseModal(false);
      return;
    }
    if (files.length === 0) {
      toast.error("Please select at least one .docx or .pdf file");
      return;
    }

    setIsPending(true);
    setImportDone(false);
    let totalImported = 0;
    let totalSkipped = 0;
    const allErrors: string[] = [];
    setImportProgress({
      doneFiles: 0,
      totalFiles: files.length,
      percent: 5,
      status: `Starting import of ${files.length} file(s)...`,
      imported: 0,
      skipped: 0,
      logs: [`Starting import of ${files.length} file(s)...`],
    });

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgressText(
          `Importing ${i + 1}/${files.length}: ${file.name}...`,
        );
        let res: Response | null = null;
        let rawText = "";
        let data: {
          success?: boolean;
          importedCount?: number;
          skippedCount?: number;
          errors?: string[];
          error?: string;
        } = {};

        for (let attempt = 1; attempt <= 2; attempt++) {
          const formData = new FormData();
          formData.append("files", file);
          formData.append("publish", String(publishImmediately));
          if (sourceDate) {
            formData.append("sourceDate", sourceDate);
          }

          res = await fetch("/api/admin/faqs/import-file?stream=1", {
            method: "POST",
            body: formData,
          });

          data = {};
          if (res.ok && res.body) {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";
              for (const line of lines) {
                if (!line.trim()) continue;
                const evt = JSON.parse(line) as {
                  progress?: number;
                  message?: string;
                  done?: boolean;
                  success?: boolean;
                  importedCount?: number;
                  skippedCount?: number;
                  errors?: string[];
                  error?: string;
                };
                if (typeof evt.progress === "number" || evt.message) {
                  const fileWeight = 100 / files.length;
                  const overallPct = Math.min(
                    100,
                    Math.round(
                      i * fileWeight +
                        ((evt.progress ?? 0) / 100) * fileWeight,
                    ),
                  );
                  setImportProgress((prev) =>
                    prev
                      ? {
                          ...prev,
                          percent: overallPct,
                          status: evt.message ?? prev.status,
                          imported: totalImported + (evt.importedCount ?? 0),
                          skipped: totalSkipped + (evt.skippedCount ?? 0),
                          logs:
                            evt.message &&
                            prev.logs[prev.logs.length - 1] !== evt.message
                              ? [...prev.logs, evt.message]
                              : prev.logs,
                        }
                      : prev,
                  );
                }
                if (evt.done) {
                  data = {
                    success: evt.success,
                    importedCount: evt.importedCount,
                    skippedCount: evt.skippedCount,
                    errors: evt.errors,
                    error: evt.error,
                  };
                }
              }
            }
          } else {
            rawText = await res.text();
            if (rawText.trim()) {
              try {
                data = JSON.parse(rawText);
              } catch {
                break;
              }
            }
          }

          const errText = `${data.error || ""} ${(data.errors || []).join(" ")}`;
          const isTransient =
            errText.includes("503") ||
            errText.includes("UNAVAILABLE") ||
            errText.includes("cooldown");
          if (res.ok && data.success && !isTransient) {
            break;
          }
          if (!isTransient || attempt === 2) {
            break;
          }
          setProgressText(
            `Gemini busy (503), retrying ${file.name} in 5s...`,
          );
          await new Promise((r) => setTimeout(r, 5000));
        }

        if (!res) continue;

        if (rawText.trim() && Object.keys(data).length === 0) {
          allErrors.push(
            `${file.name}: Server returned non-JSON response (HTTP ${res.status}).`,
          );
          setImportProgress((prev) =>
            prev
              ? {
                  ...prev,
                  doneFiles: i + 1,
                  logs: [
                    ...prev.logs,
                    `[${i + 1}/${files.length}] ${file.name}: Error (HTTP ${res.status})`,
                  ],
                }
              : prev,
          );
          continue;
        }

        if (!res.ok || !data.success) {
          const msg = data.error || `HTTP ${res.status} (empty response / timeout)`;
          allErrors.push(`${file.name}: ${msg}`);
          setImportProgress((prev) =>
            prev
              ? {
                  ...prev,
                  doneFiles: i + 1,
                  logs: [
                    ...prev.logs,
                    `[${i + 1}/${files.length}] ${file.name}: Failed — ${msg}`,
                  ],
                }
              : prev,
          );
          continue;
        }

        const fileImported = data.importedCount ?? 0;
        const fileSkipped = data.skippedCount ?? 0;
        totalImported += fileImported;
        totalSkipped += fileSkipped;
        if (data.errors?.length) {
          allErrors.push(...data.errors);
        }

        setImportProgress((prev) =>
          prev
            ? {
                ...prev,
                doneFiles: i + 1,
                percent: Math.round(((i + 1) / files.length) * 100),
                status: `Completed ${i + 1}/${files.length} file(s)`,
                imported: totalImported,
                skipped: totalSkipped,
                logs: [
                  ...prev.logs,
                  `[${i + 1}/${files.length}] ${file.name}: +${fileImported} imported${fileSkipped > 0 ? `, ${fileSkipped} duplicate(s) skipped` : ""}`,
                ],
              }
            : prev,
        );
      }

      if (allErrors.length > 0 && totalImported === 0 && totalSkipped === 0) {
        throw new Error(allErrors[0]);
      }

      const dupNote =
        totalSkipped > 0 ? `, skipped ${totalSkipped} duplicate(s)` : "";
      if (allErrors.length > 0) {
        toast.warning(
          `Imported ${totalImported} Q&A(s)${dupNote} with ${allErrors.length} warning(s): ${allErrors[0]}`,
        );
      } else {
        toast.success(
          `Imported ${totalImported} Q&A(s)${dupNote} successfully!`,
        );
      }

      setImportProgress((prev) =>
        prev
          ? {
              ...prev,
              percent: 100,
              status:
                allErrors.length > 0
                  ? `Finished with ${allErrors.length} warning(s)`
                  : "Import Complete!",
              imported: totalImported,
              skipped: totalSkipped,
              logs: [
                ...prev.logs,
                `Summary: +${totalImported} imported${dupNote}${allErrors.length > 0 ? ` (${allErrors.length} warning(s))` : ""}.`,
              ],
            }
          : prev,
      );
      setFiles([]);
      setImportDone(true);
      onSuccess();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to import FAQ files",
      );
      setImportDone(true);
    } finally {
      setIsPending(false);
      setProgressText(null);
    }
  };

  return (
    <AdminDialogShell
      open={open}
      onOpenChange={handleCloseModal}
      title="Import Q&A from Doc / PDF"
      description="Select one or more .docx, .pdf, .txt, or .md files. AI will automatically extract Q&As, assign categories & tags, extract links, and generate search embeddings."
      onSubmit={handleSubmit}
      submitText={
        isPending
          ? (progressText ?? "Extracting & Importing...")
          : importDone
            ? "Done (Close)"
            : "Extract & Import"
      }
      isPending={isPending}
      maxWidthClass="sm:max-w-[540px]"
    >
      <div className="grid gap-2">
        <Label htmlFor="faq-import-files">Select Files (.docx, .pdf)</Label>
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-border p-4 bg-muted/30">
          <FileUp className="w-5 h-5 text-primary shrink-0" />
          <Input
            id="faq-import-files"
            type="file"
            accept=".docx,.pdf,.txt,.md"
            multiple
            disabled={isPending}
            onChange={(e) => {
              setFiles(Array.from(e.target.files ?? []));
              setImportDone(false);
              setImportProgress(null);
            }}
            className="cursor-pointer border-0 bg-transparent p-0 file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1 file:text-xs file:font-medium file:text-primary"
          />
        </div>
        {files.length > 0 && (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            Selected {files.length} file{files.length === 1 ? "" : "s"}:{" "}
            {files.map((f) => f.name).join(", ")}
          </p>
        )}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="faq-import-date">Source Date (optional)</Label>
        <Input
          id="faq-import-date"
          type="date"
          value={sourceDate}
          onChange={(e) => setSourceDate(e.target.value)}
          disabled={isPending}
        />
        <p className="text-[11px] text-muted-foreground">
          Leave blank to auto-detect from filename (e.g. &ldquo;8 December 2026&rdquo;) or use today&apos;s date.
        </p>
      </div>

      <div className="flex items-center space-x-2 pt-1">
        <Checkbox
          id="faq-import-publish"
          checked={publishImmediately}
          onCheckedChange={(c) => setPublishImmediately(!!c)}
          disabled={isPending}
        />
        <Label htmlFor="faq-import-publish" className="cursor-pointer">
          Publish immediately (visible on public /faq page)
        </Label>
      </div>

      {importProgress && (
        <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="truncate pr-2">
              {importProgress.status} ({importProgress.percent}%)
            </span>
            <span className="text-primary tabular-nums shrink-0">
              +{importProgress.imported} imported
              {importProgress.skipped > 0
                ? ` • ${importProgress.skipped} skipped`
                : ""}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{
                width: `${importProgress.percent}%`,
              }}
            />
          </div>
          <div className="max-h-28 overflow-y-auto rounded bg-background/80 border border-border/60 p-2 font-mono text-[11px] space-y-0.5 text-muted-foreground">
            {importProgress.logs.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </div>
        </div>
      )}
    </AdminDialogShell>
  );
};
