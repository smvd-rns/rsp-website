"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { createFaq, updateFaq } from "@/app/actions/faq-actions";
import { QueryMarkdown } from "@/app/queries/_components/query-markdown";
import { AdminDialogShell } from "@/components/admin/admin-dialog-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/lib/toast";
import type { Faq, FaqAttachment } from "@/types";

interface FaqDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  faq?: Faq | null;
  categoryId: number;
  categories: { id: number; name: string }[];
  onSuccess: () => void;
}

export const FaqDialog = ({
  open,
  onOpenChange,
  faq,
  categoryId,
  categories,
  onSuccess,
}: FaqDialogProps) => {
  const [selectedCatId, setSelectedCatId] = useState<string>("");
  const [extraCategoryIds, setExtraCategoryIds] = useState<number[]>([]);
  const [autoCategorize, setAutoCategorize] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [sourceDate, setSourceDate] = useState("");
  const [attachments, setAttachments] = useState<FaqAttachment[]>([]);
  const [newAttTitle, setNewAttTitle] = useState("");
  const [newAttUrl, setNewAttUrl] = useState("");
  const [newAttType, setNewAttType] = useState<FaqAttachment["type"]>("link");
  const [showPreview, setShowPreview] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (faq) {
      setSelectedCatId(String(faq.category_id));
      setExtraCategoryIds(
        (faq.category_ids ?? []).filter((id) => id !== faq.category_id),
      );
      setAutoCategorize(false);
      setQuestion(faq.question);
      setAnswer(faq.answer);
      setTagsInput(Array.isArray(faq.tags) ? faq.tags.join(", ") : "");
      setSourceDate(
        faq.source_date ? String(faq.source_date).slice(0, 10) : "",
      );
      setAttachments(Array.isArray(faq.attachments) ? faq.attachments : []);
      setIsPublished(faq.is_published ?? true);
    } else {
      setSelectedCatId(String(categoryId || ""));
      setExtraCategoryIds([]);
      setAutoCategorize(false);
      setQuestion("");
      setAnswer("");
      setTagsInput("");
      setSourceDate("");
      setAttachments([]);
      setIsPublished(true);
    }
    setShowPreview(false);
    setNewAttTitle("");
    setNewAttUrl("");
    setNewAttType("link");
  }, [faq, categoryId, open]);

  const parsedTags = tagsInput
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const handleAddAttachment = () => {
    const url = newAttUrl.trim();
    if (!url) {
      toast.error("Please enter a link or material URL");
      return;
    }
    setAttachments((prev) => [
      ...prev,
      {
        title: newAttTitle.trim() || url,
        url,
        type: newAttType || "link",
      },
    ]);
    setNewAttTitle("");
    setNewAttUrl("");
    setNewAttType("link");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCatId || !question.trim() || !answer.trim()) {
      toast.error("Please fill in all required fields");
      return;
    }

    startTransition(async () => {
      const catId = Number(selectedCatId);
      const mergedCatIds = Array.from(
        new Set([catId, ...extraCategoryIds].filter((id) => Number.isFinite(id) && id > 0)),
      );
      const payload = {
        category_id: catId,
        category_ids: mergedCatIds,
        auto_categorize: !faq && autoCategorize,
        question,
        answer,
        is_published: isPublished,
        tags: parsedTags,
        attachments,
        source_date: sourceDate || null,
        source_file: faq?.source_file ?? null,
      };
      const res = faq
        ? await updateFaq(faq.id, payload)
        : await createFaq(payload);

      if (res.success) {
        toast.success(
          faq ? "FAQ updated successfully" : "FAQ created successfully",
        );
        onSuccess();
        onOpenChange(false);
      } else {
        toast.error(res.error || "Something went wrong");
      }
    });
  };

  return (
    <AdminDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={faq ? "Edit FAQ Item" : "Add FAQ Item"}
      description={
        faq
          ? "Update question, answer, tags, and attached links or materials."
          : "Create a new FAQ with tags and reference materials."
      }
      onSubmit={handleSubmit}
      submitText={faq ? "Save Changes" : "Create FAQ"}
      isPending={isPending}
      maxWidthClass="sm:max-w-[680px]"
    >
      <div className="grid gap-2">
        <Label htmlFor="faq-category">Primary Category</Label>
        <Select
          value={selectedCatId}
          onValueChange={setSelectedCatId}
          disabled={isPending}
        >
          <SelectTrigger id="faq-category">
            <SelectValue placeholder="Select Category" />
          </SelectTrigger>
          <SelectContent>
            {categories.map((cat) => (
              <SelectItem key={cat.id} value={String(cat.id)}>
                {cat.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {categories.length > 1 && (
        <div className="grid gap-2">
          <Label>Additional Categories (multi-category)</Label>
          <div className="flex flex-wrap gap-1.5 rounded-md border border-border p-2.5 bg-muted/20 max-h-28 overflow-y-auto">
            {categories
              .filter((cat) => String(cat.id) !== selectedCatId)
              .map((cat) => {
                const active = extraCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      setExtraCategoryIds((prev) =>
                        prev.includes(cat.id)
                          ? prev.filter((id) => id !== cat.id)
                          : [...prev, cat.id],
                      )
                    }
                    className={`px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-foreground/80 border-border hover:bg-muted"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {!faq && (
        <div className="flex items-center space-x-2">
          <Checkbox
            id="faq-auto-categorize"
            checked={autoCategorize}
            onCheckedChange={(checked) => setAutoCategorize(Boolean(checked))}
            disabled={isPending}
          />
          <Label
            htmlFor="faq-auto-categorize"
            className="text-xs font-normal text-muted-foreground cursor-pointer"
          >
            Auto-assign additional categories & create new topics with AI
          </Label>
        </div>
      )}

      <div className="grid gap-2">
        <Label htmlFor="faq-question">Question</Label>
        <Input
          id="faq-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. How do I stay focused while chanting?"
          disabled={isPending}
        />
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="faq-answer">Answer (Markdown supported)</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => setShowPreview((p) => !p)}
          >
            {showPreview ? "Edit" : "Preview"}
          </Button>
        </div>
        {showPreview ? (
          <div className="min-h-[160px] max-h-[340px] overflow-y-auto rounded-md border border-border bg-muted/30 p-3 text-sm">
            <QueryMarkdown content={answer} />
          </div>
        ) : (
          <Textarea
            id="faq-answer"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Detailed answer text (supports **bold**, lists, [links](https://...))..."
            rows={8}
            className="min-h-[180px] max-h-[340px] overflow-y-auto resize-y"
            disabled={isPending}
          />
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="faq-tags">Tags (comma-separated)</Label>
        <Input
          id="faq-tags"
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          placeholder="e.g. chanting, japa, mind-control, chaitanya-lila"
          disabled={isPending}
        />
        {parsedTags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {parsedTags.map((t) => (
              <Badge key={t} variant="secondary" className="text-xs">
                #{t}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="faq-source-date">Source Date (optional)</Label>
        <Input
          id="faq-source-date"
          type="date"
          value={sourceDate}
          onChange={(e) => setSourceDate(e.target.value)}
          disabled={isPending}
        />
      </div>

      <div className="grid gap-2">
        <Label>Links &amp; Materials</Label>
        {attachments.length > 0 && (
          <div className="space-y-1.5">
            {attachments.map((att, idx) => (
              <div
                key={`${att.url}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0 flex-1 truncate">
                  <span className="font-medium uppercase text-muted-foreground mr-1.5">
                    [{att.type || "link"}]
                  </span>
                  <span className="font-medium">{att.title}</span>
                  <span className="text-muted-foreground ml-1.5">
                    ({att.url})
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-destructive shrink-0"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr_1fr_auto] gap-2">
          <Select
            value={newAttType}
            onValueChange={(v) => setNewAttType(v as FaqAttachment["type"])}
            disabled={isPending}
          >
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="link">Link</SelectItem>
              <SelectItem value="pdf">PDF</SelectItem>
              <SelectItem value="audio">Audio</SelectItem>
              <SelectItem value="material">Material</SelectItem>
            </SelectContent>
          </Select>
          <Input
            value={newAttTitle}
            onChange={(e) => setNewAttTitle(e.target.value)}
            placeholder="Title (optional)"
            className="h-9"
            disabled={isPending}
          />
          <Input
            value={newAttUrl}
            onChange={(e) => setNewAttUrl(e.target.value)}
            placeholder="https://..."
            className="h-9"
            disabled={isPending}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1"
            onClick={handleAddAttachment}
            disabled={isPending}
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </Button>
        </div>
      </div>

      {faq?.source_file && (
        <p className="text-xs text-muted-foreground">
          Imported from: <span className="font-mono">{faq.source_file}</span>
        </p>
      )}

      <div className="flex items-center space-x-2 pt-2">
        <Checkbox
          id="faq-published"
          checked={isPublished}
          onCheckedChange={(c) => setIsPublished(!!c)}
          disabled={isPending}
        />
        <Label htmlFor="faq-published" className="cursor-pointer">
          Published (visible to users)
        </Label>
      </div>
    </AdminDialogShell>
  );
};
