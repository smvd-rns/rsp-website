"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Share2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import type { PhotoAlbumImage } from "@/types/photo-gallery";

interface PhotoLightboxProps {
  images: PhotoAlbumImage[];
  albumTitle: string;
  currentIndex: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onShare: () => void;
}

const PRELOAD_OFFSETS = [-2, -1, 1, 2];

export const getHighResUrl = (gdriveFileId: string): string =>
  `/api/drive-image/${gdriveFileId}?s=1600`;

export const getThumbUrl = (gdriveFileId: string): string =>
  `/api/drive-image/${gdriveFileId}?s=400`;

export const PhotoLightbox = ({
  images,
  albumTitle,
  currentIndex,
  onIndexChange,
  onClose,
  onShare,
}: PhotoLightboxProps) => {
  const [loadedIds, setLoadedIds] = useState<Set<number>>(() => new Set());
  const thumbStripRef = useRef<HTMLDivElement | null>(null);
  const thumbButtonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const mainImgRef = useRef<HTMLImageElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const activeImage = images[currentIndex] ?? null;
  const isLoaded = activeImage
    ? loadedIds.has(activeImage.id)
    : false;

  const markLoaded = useCallback((id: number) => {
    setLoadedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const showPrev = useCallback(() => {
    if (images.length === 0) return;
    onIndexChange((currentIndex - 1 + images.length) % images.length);
  }, [currentIndex, images.length, onIndexChange]);

  const showNext = useCallback(() => {
    if (images.length === 0) return;
    onIndexChange((currentIndex + 1) % images.length);
  }, [currentIndex, images.length, onIndexChange]);

  // Check if the current image is already complete in browser cache
  useEffect(() => {
    if (!activeImage) return;
    if (mainImgRef.current?.complete && mainImgRef.current.naturalWidth > 0) {
      markLoaded(activeImage.id);
    }
  }, [activeImage, markLoaded]);

  // Preload adjacent high-res images so Next/Prev navigation feels instant
  useEffect(() => {
    if (images.length <= 1) return;
    PRELOAD_OFFSETS.forEach((offset) => {
      const targetIdx = (currentIndex + offset + images.length) % images.length;
      const target = images[targetIdx];
      if (!target || loadedIds.has(target.id)) return;
      const preloader = new window.Image();
      preloader.onload = () => markLoaded(target.id);
      preloader.src = getHighResUrl(target.gdrive_file_id);
    });
  }, [currentIndex, images, loadedIds, markLoaded]);

  // Lock background page scroll while lightbox is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") showPrev();
      else if (e.key === "ArrowRight") showNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, showPrev, showNext]);

  // Keep active thumbnail centered in the horizontal strip
  useEffect(() => {
    if (!activeImage) return;
    const btn = thumbButtonRefs.current.get(activeImage.id);
    if (btn && typeof btn.scrollIntoView === "function") {
      btn.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [activeImage]);

  const scrollThumbStrip = (direction: "left" | "right") => {
    const container = thumbStripRef.current;
    if (!container) return;
    const offset = Math.max(container.clientWidth * 0.7, 240);
    container.scrollBy({
      left: direction === "left" ? -offset : offset,
      behavior: "smooth",
    });
  };

  if (!activeImage || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${albumTitle} photo viewer`}
      className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-black/80 backdrop-blur-sm flex items-center justify-center px-3 py-6 sm:px-6 sm:py-10 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[85dvh] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="w-full flex items-center justify-between pb-2 text-white shrink-0">
          <span className="text-xs sm:text-sm font-medium text-white/90 truncate pr-4">
            {currentIndex + 1} / {images.length} &middot; {albumTitle}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close viewer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Main Centered Photo Area */}
        <div
          className="relative w-full min-h-0 flex items-center justify-center px-2 sm:px-14 py-1"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const startX = touchStartXRef.current;
            const endX = e.changedTouches[0]?.clientX;
            touchStartXRef.current = null;
            if (startX === null || endX === undefined) return;
            const delta = endX - startX;
            if (Math.abs(delta) > 48) {
              if (delta > 0) showPrev();
              else showNext();
            }
          }}
        >
          {images.length > 1 && (
            <button
              type="button"
              onClick={showPrev}
              className="absolute left-1 sm:left-2 z-20 p-1.5 sm:p-2.5 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white transition-colors cursor-pointer"
              aria-label="Previous photo"
            >
              <ChevronLeft className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
          )}

          <div className="relative w-full flex items-center justify-center min-h-0">
            {/* Instant cached thumbnail preview while high-res loads */}
            {!isLoaded && (
              <>
                <img
                  src={getThumbUrl(activeImage.gdrive_file_id)}
                  alt={activeImage.file_name}
                  className="max-h-[58dvh] sm:max-h-[64dvh] max-w-full object-contain rounded-lg opacity-90"
                />
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 text-white/90 text-xs pointer-events-none">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading HD...</span>
                </div>
              </>
            )}

            <img
              ref={mainImgRef}
              key={activeImage.id}
              src={getHighResUrl(activeImage.gdrive_file_id)}
              alt={activeImage.file_name}
              onLoad={() => markLoaded(activeImage.id)}
              onError={() => markLoaded(activeImage.id)}
              className={cn(
                "max-h-[58dvh] sm:max-h-[64dvh] max-w-full object-contain rounded-lg shadow-2xl",
                !isLoaded && "sr-only",
              )}
            />
          </div>

          {images.length > 1 && (
            <button
              type="button"
              onClick={showNext}
              className="absolute right-1 sm:right-2 z-20 p-1.5 sm:p-2.5 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white transition-colors cursor-pointer"
              aria-label="Next photo"
            >
              <ChevronRight className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
          )}
        </div>

        {/* Action Bar: Download & Share */}
        <div className="flex items-center justify-center gap-4 sm:gap-5 py-1.5 sm:py-2 text-white shrink-0">
          <a
            href={getHighResUrl(activeImage.gdrive_file_id)}
            download={activeImage.file_name}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-white/90 hover:text-white transition-colors px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full hover:bg-white/10"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Download</span>
          </a>
          <button
            type="button"
            onClick={onShare}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-white/90 hover:text-white transition-colors px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full hover:bg-white/10 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Share</span>
          </button>
        </div>

        {/* Bottom Thumbnail Strip */}
        {images.length > 1 && (
          <div className="w-full max-w-4xl mx-auto pt-1 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => scrollThumbStrip("left")}
              className="hidden sm:flex p-1.5 rounded-full border border-white/25 bg-black/40 hover:bg-white/15 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Scroll thumbnails left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={thumbStripRef}
              className="flex-1 flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {images.map((img, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={img.id}
                    ref={(el) => {
                      if (el) thumbButtonRefs.current.set(img.id, el);
                      else thumbButtonRefs.current.delete(img.id);
                    }}
                    type="button"
                    onClick={() => onIndexChange(idx)}
                    aria-label={`View photo ${idx + 1}: ${img.file_name}`}
                    aria-current={isActive ? "true" : undefined}
                    className={cn(
                      "relative w-11 h-11 sm:w-16 sm:h-16 shrink-0 rounded-lg overflow-hidden transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      isActive
                        ? "ring-2 ring-primary opacity-100 scale-105"
                        : "opacity-55 hover:opacity-90",
                    )}
                  >
                    <img
                      src={getThumbUrl(img.gdrive_file_id)}
                      alt={img.file_name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => scrollThumbStrip("right")}
              className="hidden sm:flex p-1.5 rounded-full border border-white/25 bg-black/40 hover:bg-white/15 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Scroll thumbnails right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
