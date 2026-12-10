"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpenCheck,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  QUICK_ANSWER_TEMPLATES,
  type QuickAnswerTemplate,
} from "./query-constants";
import { QuickAnswerDialog } from "./quick-answer-dialog";

const QUICK_ANSWERS_QUERY_KEY = ["admin", "quick-answers"] as const;

interface QuickAnswersPickerProps {
  onSelect: (template: QuickAnswerTemplate) => void;
  disabled?: boolean;
}

/**
 * Searchable popover allowing admins to insert, create, edit, and delete
 * quick answer templates in a shared bank.
 */
export const QuickAnswersPicker = ({
  onSelect,
  disabled = false,
}: QuickAnswersPickerProps) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] =
    useState<QuickAnswerTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuickAnswerTemplate | null>(
    null,
  );

  const { data: templates = QUICK_ANSWER_TEMPLATES, isLoading } = useQuery<
    QuickAnswerTemplate[]
  >({
    queryKey: QUICK_ANSWERS_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch("/api/admin/quick-answers");
      const json = (await res.json()) as {
        quickAnswers?: QuickAnswerTemplate[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load quick answers");
      }
      return json.quickAnswers ?? [];
    },
    staleTime: 60_000,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      id?: string;
      title: string;
      category: string;
      content: string;
    }) => {
      const isEdit = Boolean(payload.id);
      const res = await fetch("/api/admin/quick-answers", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        quickAnswer?: QuickAnswerTemplate;
        error?: string;
      };
      if (!res.ok || !json.quickAnswer) {
        throw new Error(json.error || "Failed to save quick answer");
      }
      return json.quickAnswer;
    },
    onSuccess: (_saved, variables) => {
      queryClient.invalidateQueries({ queryKey: QUICK_ANSWERS_QUERY_KEY });
      toast.success(
        variables.id ? "Quick answer updated." : "Quick answer created.",
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to save quick answer",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(
        `/api/admin/quick-answers?id=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to delete quick answer");
      }
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUICK_ANSWERS_QUERY_KEY });
      toast.success("Quick answer deleted.");
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete quick answer",
      );
    },
  });

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.content.toLowerCase().includes(q),
    );
  }, [search, templates]);

  const handleChoose = (template: QuickAnswerTemplate) => {
    onSelect(template);
    setOpen(false);
    setSearch("");
  };

  const handleOpenCreate = () => {
    setEditingTemplate(null);
    setOpen(false);
    setDialogOpen(true);
  };

  const handleOpenEdit = (
    e: React.MouseEvent,
    template: QuickAnswerTemplate,
  ) => {
    e.stopPropagation();
    setEditingTemplate(template);
    setOpen(false);
    setDialogOpen(true);
  };

  const handleOpenDelete = (
    e: React.MouseEvent,
    template: QuickAnswerTemplate,
  ) => {
    e.stopPropagation();
    setOpen(false);
    setDeleteTarget(template);
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>Quick Answers</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 sm:w-96 p-0" sideOffset={6}>
          <div className="p-2.5 border-b border-border flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quick answers (e.g. Brahmachari, PPT)..."
              className="h-7 text-xs border-0 bg-transparent px-0 focus-visible:ring-0"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleOpenCreate}
              className="h-7 px-2 text-xs gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </Button>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
            {isLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Loading quick answers...</span>
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No matching quick answers found.
              </div>
            ) : (
              filteredTemplates.map((template) => (
                <div
                  key={template.id}
                  className="group rounded-md hover:bg-muted/70 transition-colors flex items-start gap-1 p-1.5"
                >
                  <button
                    type="button"
                    onClick={() => handleChoose(template)}
                    className="flex-1 min-w-0 text-left p-1 flex flex-col gap-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5 min-w-0">
                        <BookOpenCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="truncate">{template.title}</span>
                      </span>
                      <Badge
                        variant="secondary"
                        className="text-[10px] px-1.5 py-0 shrink-0"
                      >
                        {template.category}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-2 pl-5">
                      {template.preview}
                    </p>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={(e) => handleOpenEdit(e, template)}
                      title="Edit quick answer"
                      aria-label={`Edit ${template.title}`}
                      className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={(e) => handleOpenDelete(e, template)}
                      title="Delete quick answer"
                      aria-label={`Delete ${template.title}`}
                      className="h-6 w-6 text-muted-foreground hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>

      <QuickAnswerDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingTemplate={editingTemplate}
        onSave={async (payload) => {
          await saveMutation.mutateAsync(payload);
        }}
        isSaving={saveMutation.isPending}
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Quick Answer?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.title}
              </span>{" "}
              from the Quick Answers bank? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleteMutation.isPending}
              className="cursor-pointer"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) {
                  deleteMutation.mutate(deleteTarget.id);
                }
              }}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
