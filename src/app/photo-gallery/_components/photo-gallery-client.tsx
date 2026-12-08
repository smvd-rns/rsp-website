"use client";

import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Images,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PhotoGalleryListResult } from "@/types/photo-gallery";
import { PhotoAlbumCard } from "./photo-album-card";

interface PhotoGalleryClientProps {
  initialData: PhotoGalleryListResult;
  initialSearch: string;
  initialFromDate: string;
  initialToDate: string;
}

export const PhotoGalleryClient = ({
  initialData,
  initialSearch,
  initialFromDate,
  initialToDate,
}: PhotoGalleryClientProps) => {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(initialToDate);
  const fromInputRef = useRef<HTMLInputElement | null>(null);
  const toInputRef = useRef<HTMLInputElement | null>(null);

  const navigateWithParams = (overrides: {
    search?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const params = new URLSearchParams();
    const s = (overrides.search ?? search).trim();
    const f = (overrides.fromDate ?? fromDate).trim();
    const t = (overrides.toDate ?? toDate).trim();
    const p = overrides.page ?? 1;
    const ps = overrides.pageSize ?? initialData.pageSize;

    if (s) params.set("q", s);
    if (f) params.set("from", f);
    if (t) params.set("to", t);
    if (p > 1) params.set("page", String(p));
    if (ps !== 10) params.set("size", String(ps));

    const qs = params.toString();
    router.push(qs ? `/photo-gallery?${qs}` : "/photo-gallery");
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWithParams({ page: 1 });
  };

  const handleClearFilters = () => {
    setSearch("");
    setFromDate("");
    setToDate("");
    router.push("/photo-gallery");
  };

  const hasFilters = Boolean(
    initialSearch || initialFromDate || initialToDate,
  );

  return (
    <div className="flex flex-col gap-6 py-4">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground"
      >
        <Link href="/" className="hover:text-foreground transition-colors">
          Home
        </Link>
        <span>&rsaquo;</span>
        <span className="font-semibold text-foreground">Photo Gallery</span>
      </nav>

      {/* Search & Date Range Bar (single-row on mobile & desktop) */}
      <form
        onSubmit={handleFilterSubmit}
        className="flex items-center justify-between gap-2 sm:gap-3"
      >
        <div className="relative flex-1 min-w-0 sm:max-w-sm">
          <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="h-9 pl-8 sm:pl-10 text-xs sm:text-sm rounded-full border-primary/40 focus-visible:ring-primary"
          />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 rounded-full sm:rounded-2xl border border-border bg-card px-2.5 sm:px-3 py-1 sm:py-1.5 shadow-2xs shrink-0">
          <div
            onClick={() => fromInputRef.current?.showPicker?.()}
            className="relative flex items-center gap-1 text-[11px] sm:text-xs font-medium text-muted-foreground cursor-pointer"
          >
            <span>{fromDate ? fromDate.slice(5) : "From"}</span>
            <Calendar className="w-3.5 h-3.5 sm:hidden" />
            <Input
              ref={fromInputRef}
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer sm:static sm:opacity-100 sm:h-7 sm:w-auto sm:border-0 sm:bg-transparent sm:px-0.5 sm:text-xs focus-visible:ring-0"
            />
          </div>
          <span className="text-border">|</span>
          <div
            onClick={() => toInputRef.current?.showPicker?.()}
            className="relative flex items-center gap-1 text-[11px] sm:text-xs font-medium text-muted-foreground cursor-pointer"
          >
            <span>{toDate ? toDate.slice(5) : "To"}</span>
            <Calendar className="w-3.5 h-3.5 sm:hidden" />
            <Input
              ref={toInputRef}
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer sm:static sm:opacity-100 sm:h-7 sm:w-auto sm:border-0 sm:bg-transparent sm:px-0.5 sm:text-xs focus-visible:ring-0"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            className="h-7 rounded-full sm:rounded-lg px-2.5 sm:px-4 text-xs"
          >
            Go
          </Button>
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="h-7 px-1 text-muted-foreground"
              aria-label="Clear filters"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </form>

      {/* Albums 4-Column Grid */}
      {initialData.albums.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-14 text-center flex flex-col items-center gap-3">
          <Images className="w-10 h-10 text-muted-foreground/50" />
          <p className="text-base font-semibold">No photo albums found</p>
          <p className="text-sm text-muted-foreground">
            {hasFilters
              ? "Try adjusting your search or date range."
              : "Check back soon for event photos."}
          </p>
          {hasFilters && (
            <Button variant="outline" size="sm" onClick={handleClearFilters}>
              Reset Filters
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {initialData.albums.map((album, idx) => (
            <PhotoAlbumCard key={album.id} album={album} index={idx} />
          ))}
        </div>
      )}

      {/* Pagination & Page Size Selector (10 / 30 / 50) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>Show</span>
          <Select
            value={String(initialData.pageSize)}
            onValueChange={(val) =>
              navigateWithParams({ page: 1, pageSize: Number(val) })
            }
          >
            <SelectTrigger className="h-8 w-[68px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="30">30</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>
          <span className="hidden sm:inline">
            per page &middot; {initialData.total}{" "}
            {initialData.total === 1 ? "album" : "albums"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={initialData.page <= 1}
            onClick={() => navigateWithParams({ page: initialData.page - 1 })}
            className="gap-1 h-8 px-2.5 text-xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </Button>
          <span className="text-xs font-medium px-1.5">
            {initialData.page} / {initialData.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={initialData.page >= initialData.totalPages}
            onClick={() => navigateWithParams({ page: initialData.page + 1 })}
            className="gap-1 h-8 px-2.5 text-xs"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
