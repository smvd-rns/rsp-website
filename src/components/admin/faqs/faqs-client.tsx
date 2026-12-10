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
  Sparkles,
  Square,
  Trash,
  X,
} from "lucide-react";
import { useRef, useState, useTransition } from "react";
import {
  autoCategorizeExistingFaqs,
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
  const [selectedCategoryId, setActiveCategoryId] = useState<number | "all">(
    "all",
  );
  const [visibleLimit, setVisibleLimit] = useState(50);
  const activeCategoryId = selectedCategoryId;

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
  const [isAutoCategorizing, setIsAutoCategorizing] = useState(false);
  const [autoCatProgress, setAutoCatProgress] = useState<string | null>(null);
  const [autoCatStats, setAutoCatStats] = useState<{
    processed: number;
    total: number;
    remaining: number;
    createdCategories: string[];
    logs: string[];
    done: boolean;
  } | null>(null);
  const stopAutoCatRef = useRef(false);

  // Find active category and its FAQs
  const activeCategory =
    activeCategoryId === "all"
      ? null
      : initialCategories.find((c) => c.id === activeCategoryId) ?? null;
  const categoryFaqs = (
    activeCategoryId === "all"
      ? initialFaqs
      : initialFaqs.filter(
          (f) =>
            f.category_id === activeCategoryId ||
            Boolean(f.category_ids?.includes(activeCategoryId)),
        )
  ).sort((a, b) => (a.order_ind || 0) - (b.order_ind || 0));

  const draftIdsInCategory = categoryFaqs
    .filter((f) => !f.is_published)
    .map((f) => f.id);

  const activeFaqs = categoryFaqs.filter((f) => {
    if (statusFilter === "published" && !f.is_published) return false;
    if (statusFilter === "draft" && f.is_published) return false;
    const q = searchFilter.trim().toLowerCase();
    if (!q) return true;
    const idQuery = q.replace(/^#/, "");
    return (
      String(f.id) === idQuery ||
      f.question.toLowerCase().includes(q) ||
      f.answer.toLowerCase().includes(q) ||
      (f.tags ?? []).some((t) => t.toLowerCase().includes(q))
    );
  });
  const visibleFaqs = activeFaqs.slice(0, visibleLimit);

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

  const runAutoCategorize = async (options?: {
    categoryId?: number;
    categoryName?: string;
    onlyUncategorized?: boolean;
  }) => {
    if (isAutoCategorizing) return;
    setIsAutoCategorizing(true);
    stopAutoCatRef.current = false;
    let totalProcessed = 0;
    let initialTotal = 0;
    let batchNum = 0;
    let offset = 0;
    const onlyUncategorized = options?.onlyUncategorized ?? true;
    const allCreated: string[] = [];
    const nowTime = () => new Date().toLocaleTimeString();
    const scopeLabel = options?.categoryName
      ? `Segregating "${options.categoryName}"`
      : "AI auto-categorization";

    setAutoCatStats({
      processed: 0,
      total: 0,
      remaining: 0,
      createdCategories: [],
      logs: [`[${nowTime()}] Starting ${scopeLabel} (35 FAQs/batch)...`],
      done: false,
    });

    try {
      while (true) {
        if (stopAutoCatRef.current) {
          setAutoCatStats((prev) =>
            prev
              ? {
                  ...prev,
                  done: true,
                  logs: [
                    ...prev.logs,
                    `[${nowTime()}] Paused by user.`,
                  ],
                }
              : prev,
          );
          toast.info("Auto-categorization paused.");
          break;
        }

        batchNum += 1;
        setAutoCatProgress(
          initialTotal > 0
            ? `${totalProcessed}/${initialTotal}`
            : totalProcessed > 0
              ? `Categorized ${totalProcessed}...`
              : "Starting AI...",
        );

        let res: Awaited<ReturnType<typeof autoCategorizeExistingFaqs>> | null =
          null;
        for (let attempt = 1; attempt <= 3; attempt++) {
          if (stopAutoCatRef.current) break;
          res = await autoCategorizeExistingFaqs({
            batchSize: 35,
            onlyUncategorized,
            allowNewCategories: true,
            categoryId: options?.categoryId,
            offset: onlyUncategorized ? 0 : offset,
          });
          if (res.success) break;
          const errMsg = res.error || "";
          const isTransient =
            errMsg.includes("503") ||
            errMsg.includes("429") ||
            errMsg.includes("UNAVAILABLE") ||
            errMsg.includes("cooldown");
          if (!isTransient || attempt === 3) break;
          const waitSec = attempt * 10;
          setAutoCatStats((prev) =>
            prev
              ? {
                  ...prev,
                  logs: [
                    ...prev.logs,
                    `[${nowTime()}] Gemini busy (503/rate limit), retrying batch ${batchNum} in ${waitSec}s (attempt ${attempt}/3)...`,
                  ],
                }
              : prev,
          );
          await new Promise((r) => setTimeout(r, waitSec * 1000));
        }

        if (!res || !res.success) {
          setAutoCatStats((prev) =>
            prev
              ? {
                  ...prev,
                  done: true,
                  logs: [
                    ...prev.logs,
                    `[${nowTime()}] Error on batch ${batchNum}: ${res?.error || "Unknown error"}`,
                  ],
                }
              : prev,
          );
          toast.error(res?.error || "Auto-categorization stopped with an error");
          break;
        }

        if (initialTotal === 0 && (res.totalPending ?? 0) > 0) {
          initialTotal = res.totalPending ?? 0;
        }

        const batchProcessed = res.processed ?? 0;
        const remaining = res.remaining ?? 0;
        totalProcessed += batchProcessed;
        if (!onlyUncategorized) {
          offset += batchProcessed;
        }
        const newCats = res.createdCategories ?? [];
        if (newCats.length > 0) {
          allCreated.push(...newCats);
        }
        onRefresh?.();

        const newCatNote =
          newCats.length > 0 ? ` • New categories: ${newCats.join(", ")}` : "";
        const logLine =
          batchProcessed > 0
            ? `[${nowTime()}] Batch ${batchNum}: ${batchProcessed} FAQs categorized (${remaining} remaining)${newCatNote}`
            : `[${nowTime()}] No matching FAQs remaining.`;

        setAutoCatStats((prev) => ({
          processed: totalProcessed,
          total: initialTotal || totalProcessed,
          remaining,
          createdCategories: [...allCreated],
          logs: [...(prev?.logs ?? []), logLine],
          done: remaining <= 0 || batchProcessed === 0,
        }));

        if (remaining <= 0 || batchProcessed === 0) {
          if (totalProcessed === 0) {
            toast.info("No FAQs needed categorization.");
          } else {
            const newCatsMsg =
              allCreated.length > 0
                ? ` Created ${allCreated.length} new categories (${allCreated.join(", ")}).`
                : "";
            toast.success(
              `Categorized ${totalProcessed} FAQ(s).${newCatsMsg}`,
            );
          }
          break;
        }

        // Pace requests (~9-10 RPM max) so Gemini RPM rate limits are never triggered
        if (!stopAutoCatRef.current) {
          await new Promise((r) => setTimeout(r, 4000));
        }
      }

      triggerSync([STORE.FAQ_CATEGORIES, STORE.FAQS]);
      queryClient.invalidateQueries({ queryKey: [STORE.FAQS] });
      onRefresh?.();
    } finally {
      setIsAutoCategorizing(false);
      setAutoCatProgress(null);
    }
  };

  const handleAutoCategorizeAll = () =>
    runAutoCategorize({ onlyUncategorized: true });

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

  const categoryCounts = new Map<number, number>();
  for (const faq of initialFaqs) {
    const catIds = [faq.category_id, ...(faq.category_ids ?? [])].filter(
      (id) => Number.isFinite(id) && id > 0,
    );
    for (const id of new Set(catIds)) {
      categoryCounts.set(id, (categoryCounts.get(id) ?? 0) + 1);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-[280px_1fr] items-start">
      {/* Category Sidebar */}
      <Card className="md:sticky md:top-20">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-bold">Categories</CardTitle>
            <Badge variant="secondary" className="text-[11px] tabular-nums">
              {sortedCats.length}
            </Badge>
          </div>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={handleAddCategory}
            title="Add Category"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="p-2 space-y-1 max-h-[calc(100vh-12rem)] overflow-y-auto">
          <button
            type="button"
            className={`w-full text-left flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              activeCategoryId === "all"
                ? "bg-warning/5 text-warning"
                : "text-foreground/80 hover:bg-muted hover:text-foreground"
            }`}
            onClick={() => {
              setActiveCategoryId("all");
              setVisibleLimit(50);
            }}
          >
            <span className="truncate mr-2">All Categories</span>
            <span className="text-xs text-muted-foreground tabular-nums px-1.5 py-0.5 rounded bg-muted/60">
              {initialFaqs.length}
            </span>
          </button>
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
                  onClick={() => {
                    setActiveCategoryId(cat.id);
                    setVisibleLimit(50);
                  }}
                >
                  <span className="truncate mr-2">{cat.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs text-muted-foreground tabular-nums px-1.5 py-0.5 rounded bg-muted/60">
                      {categoryCounts.get(cat.id) ?? 0}
                    </span>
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
                  </div>
                </button>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* FAQs List Area */}
      <div className="space-y-6">
        {activeCategoryId === "all" || activeCategory ? (
          <Card>
            <CardHeader className="space-y-3 pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="text-xl font-bold flex flex-wrap items-center gap-2 text-foreground">
                    <span>
                      {activeCategory ? activeCategory.name : "All Categories"}
                    </span>
                    {activeCategory && (
                      <Badge variant="outline" className="font-mono text-xs">
                        /{activeCategory.slug}
                      </Badge>
                    )}
                    <Badge variant="secondary" className="text-xs tabular-nums">
                      {categoryFaqs.length}{" "}
                      {categoryFaqs.length === 1 ? "question" : "questions"}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {activeCategory
                      ? "Manage the frequently asked questions in this category."
                      : "Search and manage all frequently asked questions across every category."}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeCategory && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditCategory(activeCategory)}
                      >
                        <Edit2 className="h-3.5 w-3.5 mr-1.5" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => handleDeleteCategory(activeCategory.id)}
                      >
                        <Trash className="h-3.5 w-3.5 mr-1.5" />
                        Delete
                      </Button>
                    </>
                  )}
                  <Button size="sm" onClick={handleAddFaq}>
                    <Plus className="h-4 w-4 mr-1.5" />
                    Add FAQ
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  disabled={isAutoCategorizing}
                  onClick={handleAutoCategorizeAll}
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                  {autoCatProgress ?? "Auto-Categorize AI"}
                </Button>
                {activeCategory && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs"
                    disabled={isAutoCategorizing}
                    onClick={() =>
                      runAutoCategorize({
                        categoryId: activeCategory.id,
                        categoryName: activeCategory.name,
                        onlyUncategorized: false,
                      })
                    }
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                    Segregate Category
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setIsImportDialogOpen(true)}
                >
                  <FileUp className="h-3.5 w-3.5 mr-1.5" />
                  Import Doc / PDF
                </Button>
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="pt-6 space-y-4">
              {autoCatStats && (
                <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Sparkles className="w-4 h-4 text-primary shrink-0" />
                      <span>
                        AI Auto-Categorization:{" "}
                        {autoCatStats.total > 0
                          ? `${autoCatStats.processed} / ${autoCatStats.total} FAQs (${Math.round((autoCatStats.processed / autoCatStats.total) * 100)}%)`
                          : autoCatStats.done
                            ? "Complete"
                            : "Initializing..."}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!autoCatStats.done && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => {
                            stopAutoCatRef.current = true;
                          }}
                        >
                          <Square className="w-3 h-3 mr-1" />
                          Pause
                        </Button>
                      )}
                      {autoCatStats.done && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setAutoCatStats(null)}
                        >
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {autoCatStats.total > 0 && (
                    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((autoCatStats.processed / autoCatStats.total) * 100))}%`,
                        }}
                      />
                    </div>
                  )}
                  <div className="max-h-36 overflow-y-auto rounded bg-background/80 border border-border/60 p-2 font-mono text-[11px] space-y-1 text-muted-foreground">
                    {autoCatStats.logs.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchFilter}
                    onChange={(e) => {
                      setSearchFilter(e.target.value);
                      setVisibleLimit(50);
                    }}
                    placeholder="Search by question, answer, tag, or #id..."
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
                <>
                  {visibleFaqs.map((faq, idx) => (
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
                ))}
                {activeFaqs.length > visibleLimit && (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setVisibleLimit((prev) => prev + 50)}
                    >
                      Show more ({activeFaqs.length - visibleLimit} remaining)
                    </Button>
                  </div>
                )}
              </>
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
      {initialCategories.length > 0 && (
        <FaqDialog
          open={isFaqDialogOpen}
          onOpenChange={setIsFaqDialogOpen}
          faq={editingFaq}
          categoryId={
            activeCategoryId === "all"
              ? initialCategories[0].id
              : activeCategoryId
          }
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
