"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  FileUp,
  Heart,
  Link2,
  Plus,
  Search,
  Trash,
} from "lucide-react";
import { useState, useTransition } from "react";
import {
  bulkPublishFaqs,
  deleteFaq,
  deleteFaqCategory,
  reorderFaqCategories,
  reorderFaqs,
  updateFaq,
} from "@/app/actions/faq-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { STORE } from "@/constants";
import { getDB } from "@/lib/idb";
import { swapAndReorder } from "@/lib/reorder-utils";
import { toast } from "@/lib/toast";
import { triggerSync } from "@/lib/utils";
import type { Faq, FaqCategory } from "@/types";
import { FaqCategoryDialog } from "./faq-category-dialog";
import { FaqDialog } from "./faq-dialog";
import { FaqImportDialog } from "./faq-import-dialog";

interface FaqsClientProps {
  categories: FaqCategory[];
  faqs: Faq[];
  onRefresh?: () => void;
}

export const FaqsClient = ({
  categories: initialCategories,
  faqs: initialFaqs,
  onRefresh,
}: FaqsClientProps) => {
  const queryClient = useQueryClient();
  const [selectedCategoryId, setActiveCategoryId] = useState<number | null>(
    initialCategories.length > 0 ? initialCategories[0].id : null,
  );
  const activeCategoryId =
    selectedCategoryId ??
    (initialCategories.length > 0 ? initialCategories[0].id : null);

  // Dialog States
  const [isCatDialogOpen, setIsCatDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<FaqCategory | null>(
    null,
  );

  const [isFaqDialogOpen, setIsFaqDialogOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<Faq | null>(null);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "published" | "draft"
  >("all");
  const [searchFilter, setSearchFilter] = useState("");

  const [isPending, startTransition] = useTransition();

  // Find active category and its FAQs
  const activeCategory = initialCategories.find(
    (c) => c.id === activeCategoryId,
  );
  const categoryFaqs = initialFaqs
    .filter((f) => f.category_id === activeCategoryId)
    .sort((a, b) => (a.order_ind || 0) - (b.order_ind || 0));

  const draftIdsInCategory = categoryFaqs
    .filter((f) => !f.is_published)
    .map((f) => f.id);

  const activeFaqs = categoryFaqs.filter((f) => {
    if (statusFilter === "published" && !f.is_published) return false;
    if (statusFilter === "draft" && f.is_published) return false;
    const q = searchFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      f.question.toLowerCase().includes(q) ||
      f.answer.toLowerCase().includes(q) ||
      (f.tags ?? []).some((t) => t.toLowerCase().includes(q))
    );
  });

  const handleEditCategory = (cat: FaqCategory) => {
    setEditingCategory(cat);
    setIsCatDialogOpen(true);
  };

  const handleAddCategory = () => {
    setEditingCategory(null);
    setIsCatDialogOpen(true);
  };

  const handleDeleteCategory = (id: number) => {
    if (
      !confirm(
        "Are you sure you want to delete this FAQ category? All FAQs in it will also be deleted.",
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await deleteFaqCategory(id);
      if (res.success) {
        const db = await getDB();
        if (db) {
          await db.delete(STORE.FAQ_CATEGORIES, id);
        }
        toast.success("Category deleted successfully");
        triggerSync([STORE.FAQ_CATEGORIES]);
        queryClient.invalidateQueries({ queryKey: [STORE.FAQ_CATEGORIES] });
        if (activeCategoryId === id) {
          const remaining = initialCategories.filter((c) => c.id !== id);
          setActiveCategoryId(remaining.length > 0 ? remaining[0].id : null);
        }
      } else {
        toast.error(res.error || "Failed to delete category");
      }
    });
  };

  const handleAddFaq = () => {
    setEditingFaq(null);
    setIsFaqDialogOpen(true);
  };

  const handleEditFaq = (faq: Faq) => {
    setEditingFaq(faq);
    setIsFaqDialogOpen(true);
  };

  const handleDeleteFaq = (id: number) => {
    if (!confirm("Are you sure you want to delete this FAQ item?")) {
      return;
    }
    startTransition(async () => {
      const res = await deleteFaq(id);
      if (res.success) {
        const db = await getDB();
        if (db) {
          await db.delete(STORE.FAQS, id);
        }
        toast.success("FAQ item deleted successfully");
        triggerSync([STORE.FAQS]);
        queryClient.invalidateQueries({ queryKey: [STORE.FAQS] });
      } else {
        toast.error(res.error || "Failed to delete FAQ");
      }
    });
  };

  const handleTogglePublish = (faq: Faq) => {
    startTransition(async () => {
      const res = await updateFaq(faq.id, {
        category_id: faq.category_id,
        question: faq.question,
        answer: faq.answer,
        is_published: !faq.is_published,
        tags: faq.tags ?? [],
        attachments: faq.attachments ?? [],
        source_date: faq.source_date ?? null,
        source_file: faq.source_file ?? null,
      });
      if (res.success) {
        toast.success(
          faq.is_published ? "FAQ draft saved" : "FAQ published successfully",
        );
        triggerSync([STORE.FAQS]);
        queryClient.invalidateQueries({ queryKey: [STORE.FAQS] });
      } else {
        toast.error(res.error || "Failed to update FAQ publish status");
      }
    });
  };

  const handlePublishAllDrafts = () => {
    if (draftIdsInCategory.length === 0) return;
    startTransition(async () => {
      const res = await bulkPublishFaqs(draftIdsInCategory, true);
      if (res.success) {
        toast.success(
          `Published ${draftIdsInCategory.length} draft FAQ${draftIdsInCategory.length === 1 ? "" : "s"}`,
        );
        triggerSync([STORE.FAQS]);
        queryClient.invalidateQueries({ queryKey: [STORE.FAQS] });
      } else {
        toast.error(res.error || "Failed to publish drafts");
      }
    });
  };

  // Reordering
  const handleMoveCategory = (index: number, direction: "up" | "down") => {
    const sortedCats = [...initialCategories].sort(
      (a, b) => (a.order_ind || 0) - (b.order_ind || 0),
    );
    const payload = swapAndReorder(sortedCats, index, direction);
    if (!payload) return;

    startTransition(async () => {
      const res = await reorderFaqCategories(payload);
      if (!res.success) {
        toast.error(res.error || "Failed to reorder categories");
      }
    });
  };

  const handleMoveFaq = (index: number, direction: "up" | "down") => {
    const payload = swapAndReorder(activeFaqs, index, direction);
    if (!payload) return;

    startTransition(async () => {
      const res = await reorderFaqs(payload);
      if (!res.success) {
        toast.error(res.error || "Failed to reorder FAQs");
      }
    });
  };

  const sortedCats = [...initialCategories].sort(
    (a, b) => (a.order_ind || 0) - (b.order_ind || 0),
  );

  return (
    <div className="grid gap-6 md:grid-cols-[260px_1fr]">
      {/* Category Sidebar */}
      <Card className="h-fit">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-lg font-bold">Categories</CardTitle>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={handleAddCategory}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="p-2 space-y-1">
          {sortedCats.length === 0 ? (
            <div className="text-center p-4 text-sm text-muted-foreground">
              No categories found
            </div>
          ) : (
            sortedCats.map((cat, idx) => {
              const isActive = cat.id === activeCategoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`w-full text-left flex items-center justify-between group rounded-md px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? "bg-warning/5 text-warning "
                      : "text-foreground/80 hover:bg-muted hover:text-foreground "
                  }`}
                  onClick={() => setActiveCategoryId(cat.id)}
                >
                  <span className="truncate mr-2">{cat.name}</span>
                  <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveCategory(idx, "up");
                      }}
                      disabled={idx === 0 || isPending}
                    >
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveCategory(idx, "down");
                      }}
                      disabled={idx === sortedCats.length - 1 || isPending}
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                  </div>
                </button>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* FAQs List Area */}
      <div className="space-y-6">
        {activeCategory ? (
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
              <div>
                <CardTitle className="text-xl font-bold flex items-center gap-2 text-foreground">
                  {activeCategory.name}
                  <Badge variant="outline" className="font-mono text-xs">
                    /{activeCategory.slug}
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Manage the frequently asked questions in this category.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleEditCategory(activeCategory)}
                >
                  <Edit2 className="h-4 w-4 mr-2" />
                  Edit Category
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10"
                  onClick={() => handleDeleteCategory(activeCategory.id)}
                >
                  <Trash className="h-4 w-4 mr-2" />
                  Delete
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsImportDialogOpen(true)}
                >
                  <FileUp className="h-4 w-4 mr-2" />
                  Import Doc / PDF
                </Button>
                <Button size="sm" onClick={handleAddFaq}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add FAQ
                </Button>
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="pt-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Filter questions, answers, or tags..."
                    className="pl-9 h-9"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["all", "published", "draft"] as const).map((status) => (
                    <Button
                      key={status}
                      type="button"
                      size="sm"
                      variant={statusFilter === status ? "default" : "outline"}
                      className="h-8 capitalize"
                      onClick={() => setStatusFilter(status)}
                    >
                      {status}
                    </Button>
                  ))}
                  {draftIdsInCategory.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 gap-1.5"
                      onClick={handlePublishAllDrafts}
                      disabled={isPending}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Publish Drafts ({draftIdsInCategory.length})
                    </Button>
                  )}
                </div>
              </div>

              {activeFaqs.length === 0 ? (
                <div className="text-center py-12 text-sm text-muted-foreground border-2 border-dashed border-border rounded-lg">
                  No FAQ questions match the current filter.
                </div>
              ) : (
                activeFaqs.map((faq, idx) => (
                  <div
                    key={faq.id}
                    className="p-4 border border-border rounded-lg bg-muted/50/50 text-primary-foreground/10 flex flex-col sm:flex-row justify-between items-start gap-4 transition-all hover:border-input"
                  >
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-foreground">
                          {faq.question}
                        </h4>
                        {!faq.is_published && (
                          <Badge
                            variant="secondary"
                            className="bg-muted text-muted-foreground"
                          >
                            Draft
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap line-clamp-4">
                        {faq.answer}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
                        {(faq.tags ?? []).map((t) => (
                          <Badge
                            key={t}
                            variant="outline"
                            className="text-[11px]"
                          >
                            #{t}
                          </Badge>
                        ))}
                        {(faq.attachments?.length ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Link2 className="w-3 h-3" />
                            {faq.attachments?.length} material
                            {faq.attachments?.length === 1 ? "" : "s"}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3 h-3" />
                          {faq.view_count ?? 0}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3 h-3" />
                          {faq.like_count ?? 0}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => handleTogglePublish(faq)}
                        title={faq.is_published ? "Unpublish" : "Publish"}
                        disabled={isPending}
                      >
                        {faq.is_published ? (
                          <Eye className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <EyeOff className="h-4 w-4 text-muted-foreground/80" />
                        )}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => handleMoveFaq(idx, "up")}
                        disabled={idx === 0 || isPending}
                        title="Move Up"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => handleMoveFaq(idx, "down")}
                        disabled={idx === activeFaqs.length - 1 || isPending}
                        title="Move Down"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        onClick={() => handleEditFaq(faq)}
                        title="Edit FAQ"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => handleDeleteFaq(faq.id)}
                        title="Delete FAQ"
                        disabled={isPending}
                      >
                        <Trash className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="text-center p-12 text-sm text-muted-foreground border border-border rounded-lg">
            Create or select a category to start managing FAQs.
          </div>
        )}
      </div>

      {/* Dialogs */}
      <FaqImportDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
        onSuccess={() => onRefresh?.()}
      />
      <FaqCategoryDialog
        open={isCatDialogOpen}
        onOpenChange={setIsCatDialogOpen}
        category={editingCategory}
        onSuccess={() => onRefresh?.()}
      />
      {activeCategoryId && (
        <FaqDialog
          open={isFaqDialogOpen}
          onOpenChange={setIsFaqDialogOpen}
          faq={editingFaq}
          categoryId={activeCategoryId}
          categories={initialCategories.map((c) => ({
            id: c.id,
            name: c.name,
          }))}
          onSuccess={() => onRefresh?.()}
        />
      )}
    </div>
  );
};
