"use client";

import { Loader2, RotateCw, Trash2, X } from "lucide-react";
import { useState } from "react";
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
import { Button } from "@/components/ui/button";

interface BulkSelectionBarProps {
  selectedCount: number;
  totalCount: number;
  isBusy: boolean;
  deleteLabel: string;
  confirmTitle: string;
  confirmDescription: string;
  restoreLabel?: string;
  onSelectAll: () => void;
  onClear: () => void;
  onDelete: () => Promise<void>;
  onRestore?: () => Promise<void>;
}

export const BulkSelectionBar = ({
  selectedCount,
  totalCount,
  isBusy,
  deleteLabel,
  confirmTitle,
  confirmDescription,
  restoreLabel = "Restore Selected",
  onSelectAll,
  onClear,
  onDelete,
  onRestore,
}: BulkSelectionBarProps) => {
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (selectedCount === 0) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-muted/70 border border-border/80">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="font-semibold text-foreground">
            {selectedCount} selected
          </span>
          {selectedCount < totalCount && (
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={isBusy}
              onClick={onSelectAll}
              className="h-auto p-0 text-xs font-medium cursor-pointer"
            >
              Select all {totalCount}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={onClear}
            className="h-7 px-2 text-xs text-muted-foreground cursor-pointer gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear</span>
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {onRestore && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={onRestore}
              className="h-8 text-xs gap-1.5 rounded-lg cursor-pointer"
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCw className="w-3.5 h-3.5" />
              )}
              <span>{restoreLabel}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isBusy}
            onClick={() => setConfirmOpen(true)}
            className="h-8 text-xs gap-1.5 rounded-lg cursor-pointer"
          >
            {isBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>{deleteLabel}</span>
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="rounded-2xl border border-border/80">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{confirmDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBusy} className="rounded-xl">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isBusy}
              onClick={async (e) => {
                e.preventDefault();
                await onDelete();
                setConfirmOpen(false);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-xl"
            >
              {isBusy ? "Processing..." : deleteLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
