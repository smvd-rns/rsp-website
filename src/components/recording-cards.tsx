import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Category, EnrichedRecording } from "@/types";
import { RecordingCard } from "./recording-card";
import { Button } from "./ui/button";

export interface RecordingCardsProps {
  sortedRecordings: EnrichedRecording[];
  viewMode?: "grid" | "list";
  category?: Category;
}

const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 20;
const STAGGER_MULTIPLIER = 35;
const MAX_DELAY_MS = 220;

export const getPageForRecording = (
  recordings: Pick<EnrichedRecording, "id">[],
  recordingId: string | null,
  pageSize: number,
): number | null => {
  if (!recordingId) return null;
  const targetId = Number(recordingId);
  if (!Number.isFinite(targetId)) return null;
  const idx = recordings.findIndex((r) => r.id === targetId);
  if (idx === -1) return null;
  return Math.floor(idx / pageSize) + 1;
};

// Keyboard navigation for recordings
const handleRecordingKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
  const recs = Array.from(
    document.querySelectorAll<HTMLElement>("[data-recording-item]"),
  );
  const index = recs.indexOf(e.currentTarget);
  if (index === -1) return;

  if (e.key === "ArrowDown" || e.key === "ArrowRight") {
    e.preventDefault();
    recs[(index + 1) % recs.length]?.focus();
  } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
    e.preventDefault();
    recs[(index - 1 + recs.length) % recs.length]?.focus();
  }
};

export const RecordingCards = ({
  sortedRecordings,
  viewMode = "grid",
  category,
}: RecordingCardsProps) => {
  const searchParams = useSearchParams();

  const q = searchParams.get("q");
  const m = searchParams.get("m");

  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState<number>(() => {
    return getPageForRecording(sortedRecordings, q, DEFAULT_PAGE_SIZE) ?? 1;
  });
  const [isJumping, setIsJumping] = useState<boolean>(false);

  const listTopRef = useRef<HTMLDivElement | null>(null);
  const scrolledForRef = useRef<string | null>(null);

  const totalRecordings = sortedRecordings.length;
  const showPagination = totalRecordings > DEFAULT_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(totalRecordings / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const targetPage = useMemo(
    () => getPageForRecording(sortedRecordings, q, pageSize),
    [sortedRecordings, q, pageSize],
  );

  // Sync page when navigating from search (?q=<id>) or changing recordings list
  useEffect(() => {
    if (q && targetPage !== null) {
      if (scrolledForRef.current !== q) {
        setIsJumping(true);
        setPage(targetPage);
      }
      return;
    }
    setPage((prev) => Math.min(Math.max(1, prev), totalPages));
  }, [q, targetPage, totalPages]);

  const paginatedRecordings = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRecordings.slice(start, start + pageSize);
  }, [sortedRecordings, safePage, pageSize]);

  // Single instant jump (no long smooth scroll through dozens of cards)
  useEffect(() => {
    if (!q || targetPage === null) {
      setIsJumping(false);
      return;
    }
    if (scrolledForRef.current === q) return;
    if (safePage !== targetPage) return;

    const animFrame = requestAnimationFrame(() => {
      const element = document.getElementById(`recording-${q}`);
      if (element) {
        element.scrollIntoView({
          behavior: "auto",
          block: "center",
        });
        const focusTarget =
          element.querySelector<HTMLElement>("[data-recording-item]") ||
          element;
        focusTarget.focus({ preventScroll: true });
        scrolledForRef.current = q;
      }
      setIsJumping(false);
    });

    return () => cancelAnimationFrame(animFrame);
  }, [q, targetPage, safePage, paginatedRecordings]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    setPage(clamped);
    listTopRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    listTopRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
  };

  const startIndex = totalRecordings === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalRecordings);

  const containerClassName =
    viewMode === "grid"
      ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
      : "flex flex-col gap-3";

  return (
    <div ref={listTopRef} className="relative flex flex-col gap-6">
      {isJumping && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-xs"
          aria-live="polite"
          aria-label="Opening recording"
        >
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-6 py-5 shadow-lg">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
            <span className="text-sm font-medium text-foreground">
              Opening recording...
            </span>
          </div>
        </div>
      )}

      <div className={containerClassName}>
        {paginatedRecordings.map((rec, idx) => (
          <div
            id={`recording-${rec.id}`}
            key={rec.id}
            className="opacity-0 h-full"
            style={{
              animation:
                "fadeInUp 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards",
              animationDelay: `${Math.min(
                Math.sqrt(idx) * STAGGER_MULTIPLIER,
                MAX_DELAY_MS,
              )}ms`,
            }}
          >
            <RecordingCard
              {...{ rec, q, m, viewMode, category }}
              onKeyDown={handleRecordingKeyDown}
            />
          </div>
        ))}
      </div>

      {showPagination && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span>
              Showing{" "}
              <span className="font-semibold text-foreground">
                {startIndex}–{endIndex}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-foreground">
                {totalRecordings}
              </span>
            </span>

            <span className="hidden sm:inline text-border">•</span>

            <div className="flex items-center gap-1.5">
              <label htmlFor="recordings-page-size" className="text-muted-foreground">
                Per page:
              </label>
              <select
                id="recordings-page-size"
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="h-8 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 gap-1 cursor-pointer"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(safePage - 1)}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </Button>
              <span className="min-w-[5.5rem] text-center font-medium text-foreground">
                Page {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 gap-1 cursor-pointer"
                disabled={safePage >= totalPages}
                onClick={() => handlePageChange(safePage + 1)}
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
