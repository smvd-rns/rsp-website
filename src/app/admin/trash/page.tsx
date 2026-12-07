"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Archive, Folder, Loader2, Music, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  clearTrashAction,
  moveArchiveItemToDriveTrashAction,
  restoreArchiveItemAction,
} from "@/app/actions/trash-actions";
import { CategoryTable } from "@/components/admin/category-table";
import { BulkSelectionBar } from "@/components/admin/bulk-selection-bar";
import {
  PageSizeSelect,
  PaginationFooter,
} from "@/components/admin/pagination-controls";
import { RecordingsTable } from "@/components/admin/recordings-table";
import Loading from "@/components/loading";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QUERY_KEY } from "@/constants";
import { useBulkSelection } from "@/hooks/use-bulk-selection";
import { useTrashPage } from "@/hooks/use-trash";
import { localClearTrash } from "@/lib/idb";
import { toast } from "@/lib/toast";
import type { EnrichedRecording } from "@/types";

const TrashPage = () => {
  const queryClient = useQueryClient();
  const { data, isLoading } = useTrashPage();
  const [isClearing, setIsClearing] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busyArchiveId, setBusyArchiveId] = useState<number | null>(null);
  const [archivePageSize, setArchivePageSize] = useState(10);
  const [archivePage, setArchivePage] = useState(1);
  const [isBulkArchiveBusy, setIsBulkArchiveBusy] = useState(false);

  const {
    selectedIds: selectedArchiveIds,
    toggleItem: toggleArchiveItem,
    togglePage: toggleArchivePage,
    selectAll: selectAllArchive,
    clearSelection: clearArchiveSelection,
    isAllSelected: isAllArchiveSelected,
    isSomeSelected: isSomeArchiveSelected,
  } = useBulkSelection();

  if (isLoading) {
    return <Loading />;
  }

  if (data?.initialized === false) {
    return (
      <div className="rounded-md border p-4 bg-card text-muted-foreground text-center py-8">
        Trash system not initialized.
      </div>
    );
  }

  const categories = data?.categories || [];
  const recordings = (data?.recordings as EnrichedRecording[]) || [];
  const archiveItems = data?.archiveItems || [];
  const totalCount = categories.length + recordings.length;
  const archiveTotalPages =
    archivePageSize >= 9999
      ? 1
      : Math.max(1, Math.ceil(archiveItems.length / archivePageSize));
  const safeArchivePage = Math.min(archivePage, archiveTotalPages);
  const paginatedArchiveItems =
    archivePageSize >= 9999
      ? archiveItems
      : archiveItems.slice(
        (safeArchivePage - 1) * archivePageSize,
        safeArchivePage * archivePageSize,
      );

  const handleRestoreArchive = async (archiveId: number) => {
    setBusyArchiveId(archiveId);
    const toastId = toast.loading("Restoring from Drive Archive...");
    try {
      await restoreArchiveItemAction(archiveId);
      queryClient.invalidateQueries({ queryKey: ["trash"] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY.ALL_CATEGORIES] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY.CATEGORY_PAGE] });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("trigger-sync"));
      }
      toast.success("Restored successfully", { id: toastId });
    } catch (err: unknown) {
      toast.error(
        (err as { message?: string }).message || "Failed to restore item",
        { id: toastId },
      );
    } finally {
      setBusyArchiveId(null);
    }
  };

  const handleMoveArchiveToDriveTrash = async (archiveId: number) => {
    setBusyArchiveId(archiveId);
    const toastId = toast.loading("Moving to Google Drive Trash...");
    try {
      await moveArchiveItemToDriveTrashAction(archiveId);
      queryClient.invalidateQueries({ queryKey: ["trash"] });
      toast.success("Moved to Google Drive Trash", { id: toastId });
    } catch (err: unknown) {
      toast.error(
        (err as { message?: string }).message ||
        "Failed to move to Google Drive Trash",
        { id: toastId },
      );
    } finally {
      setBusyArchiveId(null);
    }
  };

  const handleClearTrash = async () => {
    setIsClearing(true);
    const toastId = toast.loading("Emptying trash...");
    try {
      await clearTrashAction();

      await localClearTrash();

      queryClient.invalidateQueries({ queryKey: ["trash"] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY.ALL_CATEGORIES] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY.CATEGORY_PAGE] });

      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("trigger-sync"));
      }

      toast.success("Trash emptied successfully", { id: toastId });
      setDialogOpen(false);
    } catch (err: unknown) {
      toast.error(
        (err as { message?: string }).message || "Failed to empty trash",
        { id: toastId },
      );
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full pb-12">
      {/* Google-like Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-card border border-border/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-500/10 text-slate-600 dark:text-slate-400 flex items-center justify-center shrink-0 border border-slate-500/20 shadow-2xs">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-heading">
              Trash & Archive
            </h1>
            <p className="text-xs text-muted-foreground">
              Soft-deleted categories and recordings. Restore items or purge them permanently.
            </p>
          </div>
        </div>

        <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              size="sm"
              disabled={totalCount === 0 || isClearing}
              className="rounded-xl h-9 px-4 text-xs font-semibold cursor-pointer shadow-xs"
            >
              {isClearing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              )}
              <span>Empty Trash</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="rounded-2xl border border-border/80">
            <AlertDialogHeader>
              <AlertDialogTitle>Move Trash to Drive Archive?</AlertDialogTitle>
              <AlertDialogDescription>
                This will move all {categories.length} category
                {categories.length === 1 ? "" : "ies"} and {recordings.length}{" "}
                recording{recordings.length === 1 ? "" : "s"} into the{" "}
                <strong>CVMS / trash</strong> Google Drive folder (preserving
                their original folder path) and list them under the{" "}
                <strong>Drive Archive</strong> tab for recovery. Nothing is
                permanently deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isClearing} className="rounded-xl">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  handleClearTrash();
                }}
                disabled={isClearing}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-xl"
              >
                {isClearing ? "Emptying..." : "Yes, Empty Trash"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {totalCount === 0 && archiveItems.length === 0 ? (
        <Card className="border border-border/80 rounded-2xl shadow-2xs overflow-hidden bg-card p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto mb-4 border border-border/60">
            <Trash2 className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Trash is empty</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
            Soft-deleted categories and recordings will appear here. You can
            safely restore them or move them to Drive Archive.
          </p>
        </Card>
      ) : (
        <Tabs
          defaultValue={
            recordings.length > 0
              ? "recordings"
              : categories.length > 0
                ? "categories"
                : "archive"
          }
          className="w-full space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <TabsList className="bg-muted/60 p-1 rounded-xl h-auto border border-border/60">
              <TabsTrigger
                value="recordings"
                className="rounded-lg text-xs font-semibold gap-1.5 px-3 py-1.5 data-[state=active]:bg-card data-[state=active]:shadow-xs cursor-pointer"
              >
                <Music className="w-3.5 h-3.5" />
                <span>Recordings ({recordings.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="categories"
                className="rounded-lg text-xs font-semibold gap-1.5 px-3 py-1.5 data-[state=active]:bg-card data-[state=active]:shadow-xs cursor-pointer"
              >
                <Folder className="w-3.5 h-3.5" />
                <span>Categories ({categories.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="archive"
                className="rounded-lg text-xs font-semibold gap-1.5 px-3 py-1.5 data-[state=active]:bg-card data-[state=active]:shadow-xs cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Drive Archive ({archiveItems.length})</span>
              </TabsTrigger>
            </TabsList>
            <span className="text-xs text-muted-foreground">
              {totalCount} in trash • {archiveItems.length} in Drive Archive
            </span>
          </div>

          <TabsContent value="recordings" className="mt-0">
            <Card className="border border-border/80 rounded-2xl shadow-2xs overflow-hidden bg-card p-4 sm:p-5">
              <RecordingsTable recordings={recordings} isTrash />
            </Card>
          </TabsContent>

          <TabsContent value="categories" className="mt-0">
            <Card className="border border-border/80 rounded-2xl shadow-2xs overflow-hidden bg-card p-4 sm:p-5">
              <CategoryTable categories={categories} isTrash />
            </Card>
          </TabsContent>

          <TabsContent value="archive" className="mt-0">
            <Card className="border border-border/80 rounded-2xl shadow-2xs overflow-hidden bg-card p-4 sm:p-5 space-y-4">
              {archiveItems.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  No archived items in CVMS / trash yet.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Checkbox
                        aria-label="Select all archived items on page"
                        checked={
                          isAllArchiveSelected(
                            paginatedArchiveItems.map((i) => i.id),
                          )
                            ? true
                            : isSomeArchiveSelected(
                              paginatedArchiveItems.map((i) => i.id),
                            )
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={() =>
                          toggleArchivePage(
                            paginatedArchiveItems.map((i) => i.id),
                          )
                        }
                      />
                      <h3 className="text-sm font-semibold text-foreground">
                        Drive Archive ({archiveItems.length})
                      </h3>
                    </div>
                    <PageSizeSelect
                      pageSize={archivePageSize}
                      onPageSizeChange={(size) => {
                        setArchivePageSize(size);
                        setArchivePage(1);
                      }}
                    />
                  </div>
                  <BulkSelectionBar
                    selectedCount={selectedArchiveIds.size}
                    totalCount={archiveItems.length}
                    isBusy={isBulkArchiveBusy}
                    deleteLabel="Move to Drive Trash"
                    confirmTitle={`Move ${selectedArchiveIds.size} archived item(s) to Google Drive Trash?`}
                    confirmDescription="Selected items will be moved to Google Drive Trash and removed from the Drive Archive list."
                    onSelectAll={() =>
                      selectAllArchive(archiveItems.map((i) => i.id))
                    }
                    onClear={clearArchiveSelection}
                    onRestore={async () => {
                      const ids = Array.from(selectedArchiveIds);
                      if (ids.length === 0) return;
                      setIsBulkArchiveBusy(true);
                      const toastId = toast.loading(
                        `Restoring ${ids.length} item(s) from Drive Archive...`,
                      );
                      try {
                        for (const id of ids) {
                          await restoreArchiveItemAction(id);
                        }
                        clearArchiveSelection();
                        queryClient.invalidateQueries({ queryKey: ["trash"] });
                        queryClient.invalidateQueries({
                          queryKey: [QUERY_KEY.ALL_CATEGORIES],
                        });
                        queryClient.invalidateQueries({
                          queryKey: [QUERY_KEY.CATEGORY_PAGE],
                        });
                        if (typeof window !== "undefined") {
                          window.dispatchEvent(new Event("trigger-sync"));
                        }
                        toast.success(`${ids.length} item(s) restored`, {
                          id: toastId,
                        });
                      } catch (err) {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : "Failed to restore items",
                          { id: toastId },
                        );
                      } finally {
                        setIsBulkArchiveBusy(false);
                      }
                    }}
                    onDelete={async () => {
                      const ids = Array.from(selectedArchiveIds);
                      if (ids.length === 0) return;
                      setIsBulkArchiveBusy(true);
                      const toastId = toast.loading(
                        `Moving ${ids.length} item(s) to Google Drive Trash...`,
                      );
                      try {
                        for (const id of ids) {
                          await moveArchiveItemToDriveTrashAction(id);
                        }
                        clearArchiveSelection();
                        queryClient.invalidateQueries({ queryKey: ["trash"] });
                        toast.success(
                          `${ids.length} item(s) moved to Google Drive Trash`,
                          { id: toastId },
                        );
                      } catch (err) {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : "Failed to move items to Google Drive Trash",
                          { id: toastId },
                        );
                      } finally {
                        setIsBulkArchiveBusy(false);
                      }
                    }}
                  />
                  <div className="divide-y divide-border/60">
                    {paginatedArchiveItems.map((item) => (
                      <div
                        key={item.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                              <div className="flex items-start gap-3 min-w-0">
                                <Checkbox
                                  aria-label={`Select ${item.title}`}
                                  checked={selectedArchiveIds.has(item.id)}
                                  onCheckedChange={() => toggleArchiveItem(item.id)}
                                  className="mt-1 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border/60">
                                      {item.entity_type}
                                    </span>
                                    <p className="font-semibold text-sm text-foreground truncate">
                                      {item.title}
                                    </p>
                                  </div>
                                  <p className="text-xs text-muted-foreground mt-1 truncate">
                                    Path:{" "}
                                    {item.original_path_names.length > 0
                                      ? item.original_path_names.join(" → ")
                                      : "Root"}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyArchiveId === item.id}
                                  onClick={() => handleRestoreArchive(item.id)}
                                  className="h-8 text-xs gap-1.5 rounded-lg cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Restore</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={busyArchiveId === item.id}
                                  onClick={() => handleMoveArchiveToDriveTrash(item.id)}
                                  className="h-8 text-xs gap-1.5 rounded-lg cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Move to Drive Trash</span>
                                </Button>
                              </div>
                          </div>
                    ))}
                        </div>
                        <PaginationFooter
                          currentPage={safeArchivePage}
                          totalPages={archiveTotalPages}
                          pageSize={archivePageSize}
                          totalItems={archiveItems.length}
                          itemLabel="archived items"
                          onPageChange={setArchivePage}
                        />
                      </>
                    )}
                  </Card>
                </TabsContent>
            </Tabs>
      )}
          </div>
          );
};

          export default TrashPage;
