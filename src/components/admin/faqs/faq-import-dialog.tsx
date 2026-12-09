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
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [isPending, setIsPending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      toast.error("Please select at least one .docx or .pdf file");
      return;
    }

    setIsPending(true);
    try {
      const formData = new FormData();
      for (const file of files) {
        formData.append("files", file);
      }
      formData.append("publish", String(publishImmediately));

      const res = await fetch("/api/admin/faqs/import-file", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        success?: boolean;
        importedCount?: number;
        errors?: string[];
        error?: string;
      };

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Import failed");
      }

      if (data.errors && data.errors.length > 0) {
        toast.warning(
          `Imported ${data.importedCount ?? 0} Q&As with ${data.errors.length} file warning(s).`,
        );
      } else {
        toast.success(
          `Extracted and imported ${data.importedCount ?? 0} Q&A(s) successfully!`,
        );
      }

      setFiles([]);
      onSuccess();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to import FAQ files",
      );
    } finally {
      setIsPending(false);
    }
  };

  return (
    <AdminDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Import Q&A from Doc / PDF"
      description="Select one or more .docx, .pdf, .txt, or .md files. AI will automatically extract Q&As, assign categories & tags, extract links, and generate search embeddings."
      onSubmit={handleSubmit}
      submitText={isPending ? "Extracting & Importing..." : "Extract & Import"}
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
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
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
    </AdminDialogShell>
  );
};
