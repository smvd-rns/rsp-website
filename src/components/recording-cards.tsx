import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import type { Category, EnrichedRecording } from "@/types";
import { RecordingCard } from "./recording-card";

export interface RecordingCardsProps {
  sortedRecordings: EnrichedRecording[];
  viewMode?: "grid" | "list";
  category?: Category;
}

const STAGGER_START_OFFSET = 10;
const MAX_ANIMATED_ITEMS = 30;
const STAGGER_MULTIPLIER = 40;
const MAX_DELAY_MS = 250;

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

  const scrolledForRef = useRef<string | null>(null);

  const [animationStartIndex, animationEndIndex, targetRecExists] = useMemo(() => {
    const targetRecId = Number(q);
    const targetIndex = sortedRecordings.findIndex((r) => r.id === targetRecId);
    const animationStartIndex =
      targetIndex === -1 ? 0 : Math.max(0, targetIndex - STAGGER_START_OFFSET);
    return [
      animationStartIndex,
      animationStartIndex + MAX_ANIMATED_ITEMS,
      targetIndex !== -1,
    ];
  }, [sortedRecordings, q]);

  useEffect(() => {
    if (!q || !targetRecExists) return;
    if (scrolledForRef.current === q) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let timer2: ReturnType<typeof setTimeout> | undefined;
    let timer3: ReturnType<typeof setTimeout> | undefined;

    const scrollToEl = () => {
      const element = document.getElementById(`recording-${q}`);
      if (!element) return false;
      element.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      const focusTarget =
        element.querySelector<HTMLElement>("[data-recording-item]") || element;
      focusTarget.focus({ preventScroll: true });
      return true;
    };

    const animFrame = requestAnimationFrame(() => {
      if (scrollToEl()) {
        scrolledForRef.current = q;
      }
      timer = setTimeout(() => {
        if (scrollToEl()) scrolledForRef.current = q;
      }, 200);
      timer2 = setTimeout(() => {
        if (scrollToEl()) scrolledForRef.current = q;
      }, 500);
      timer3 = setTimeout(() => {
        if (scrollToEl()) scrolledForRef.current = q;
      }, 1000);
    });

    return () => {
      cancelAnimationFrame(animFrame);
      if (timer) clearTimeout(timer);
      if (timer2) clearTimeout(timer2);
      if (timer3) clearTimeout(timer3);
    };
  }, [q, targetRecExists]);

  const containerClassName =
    viewMode === "grid"
      ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
      : "flex flex-col gap-3";

  return (
    <div className={containerClassName}>
      {sortedRecordings.map((rec, idx) => {
        const shouldAnimate = idx >= animationStartIndex && idx < animationEndIndex;

        return (
          <div
            id={`recording-${rec.id}`}
            key={rec.id}
            className={shouldAnimate ? "opacity-0 h-full" : "h-full"}
            style={
              shouldAnimate
                ? {
                    animation:
                      "fadeInUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards",
                    animationDelay: `${Math.min(
                      Math.sqrt(idx - animationStartIndex) * STAGGER_MULTIPLIER,
                      MAX_DELAY_MS,
                    )}ms`,
                  }
                : undefined
            }
          >
            <RecordingCard
              {...{ rec, q, m, viewMode, category }}
              onKeyDown={handleRecordingKeyDown}
            />
          </div>
        );
      })}
    </div>
  );
};
