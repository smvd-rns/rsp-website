"use client";

import { Loader2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { QuickAnswerTemplate } from "./query-constants";

const SUGGESTED_CATEGORIES = [
  "Access & Roles",
  "Content & Downloads",
  "Technical",
  "General",
];

const DEFAULT_NEW_CONTENT = `Hare Krishna! Please accept our humble obeisances.



Ys
Media Team`;

interface QuickAnswerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTemplate: QuickAnswerTemplate | null;
  onSave: (payload: {
    id?: string;
    title: string;
    category: string;
    content: string;
  }) => Promise<void>;
  isSaving: boolean;
}

/**
 * Dialog for creating a new quick answer or updating an existing one in the bank.
 */
export const QuickAnswerDialog = ({
  open,
  onOpenChange,
  editingTemplate,
  onSave,
  isSaving,
}: QuickAnswerDialogProps) => {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [content, setContent] = useState(DEFAULT_NEW_CONTENT);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTemplate) {
      setTitle(editingTemplate.title);
      setCategory(editingTemplate.category || "General");
      setContent(editingTemplate.content);
    } else {
      setTitle("");
      setCategory("General");
      setContent(DEFAULT_NEW_CONTENT);
    }
  }, [open, editingTemplate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    const trimmedCategory = category.trim() || "General";

    if (!trimmedTitle || !trimmedContent) {
      setError("Title and reply content are required.");
      return;
    }

    setError(null);
    try {
      await onSave({
        id: editingTemplate?.id,
        title: trimmedTitle,
        category: trimmedCategory,
        content: trimmedContent,
      });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save quick answer.",
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingTemplate ? "Edit Quick Answer" : "New Quick Answer"}
          </DialogTitle>
          <DialogDescription>
            {editingTemplate
              ? "Update this quick answer template in the shared bank."
              : "Add a reusable reply template to the Quick Answers bank."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="qa-title">Title</Label>
            <Input
              id="qa-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Brahmachari / Aspiring Brahmachari Access"
              disabled={isSaving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qa-category">Category</Label>
            <Input
              id="qa-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Access & Roles"
              disabled={isSaving}
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {SUGGESTED_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  disabled={isSaving}
                  className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                    category === cat
                      ? "bg-primary/10 text-primary border-primary/30 font-medium"
                      : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qa-content">Reply Content (Markdown)</Label>
            <Textarea
              id="qa-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={8}
              placeholder="Write the quick reply message..."
              className="text-xs leading-relaxed font-sans"
              disabled={isSaving}
            />
          </div>

          {error && (
            <p className="text-xs text-destructive font-medium">{error}</p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="gap-1.5 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{editingTemplate ? "Update" : "Create"}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
