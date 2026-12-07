"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const PAGE_SIZE_OPTIONS = [
  { value: 10, label: "10" },
  { value: 30, label: "30" },
  { value: 50, label: "50" },
  { value: 9999, label: "All" },
] as const;

interface PageSizeSelectProps {
  pageSize: number;
  onPageSizeChange: (size: number) => void;
}

export const PageSizeSelect = ({
  pageSize,
  onPageSizeChange,
}: PageSizeSelectProps) => (
  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
    <span>Show</span>
    <select
      aria-label="Items per page"
      value={pageSize}
      onChange={(e) => onPageSizeChange(Number(e.target.value))}
      className="h-8 px-2 rounded-lg bg-background border border-border/80 text-foreground text-xs cursor-pointer focus:outline-hidden"
    >
      {PAGE_SIZE_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
    <span>per page</span>
  </div>
);

interface PaginationFooterProps {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  itemLabel?: string;
  onPageChange: (page: number) => void;
}

export const PaginationFooter = ({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  itemLabel = "items",
  onPageChange,
}: PaginationFooterProps) => {
  if (totalItems === 0 || pageSize >= 9999) return null;

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-2 py-2 text-xs text-muted-foreground">
      <div>
        Showing <strong className="text-foreground">{start}</strong> to{" "}
        <strong className="text-foreground">{end}</strong> of{" "}
        <strong className="text-foreground">{totalItems}</strong> {itemLabel}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="h-8 px-2.5 text-xs rounded-lg cursor-pointer gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </Button>
          <span className="px-2 font-medium text-foreground">
            {currentPage} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="h-8 px-2.5 text-xs rounded-lg cursor-pointer gap-1"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
};
