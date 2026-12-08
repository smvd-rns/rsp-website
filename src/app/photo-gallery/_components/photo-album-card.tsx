"use client";

import { Images, MapPin, Share2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { cn, copyToClipboard } from "@/lib/utils";
import type { PhotoAlbum } from "@/types/photo-gallery";

interface PhotoAlbumCardProps {
  album: PhotoAlbum;
  index: number;
}

const formatDisplayDate = (dateStr: string): string => {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
};

export const PhotoAlbumCard = ({ album, index }: PhotoAlbumCardProps) => {
  const slides = useMemo(() => album.images.slice(0, 6), [album.images]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  // Staggered interval per card so sliders don't all advance in lockstep
  const slideIntervalMs = useMemo(() => {
    const base = 3200;
    const indexOffset = (index % 5) * 850;
    const idJitter = (album.id * 370) % 1100;
    return base + indexOffset + idJitter;
  }, [album.id, index]);

  useEffect(() => {
    if (slides.length <= 1 || isHovered) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, slideIntervalMs);
    return () => clearInterval(timer);
  }, [slides.length, slideIntervalMs, isHovered]);

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const url = `${window.location.origin}/photo-gallery/${album.id}`;
    const copied = await copyToClipboard(url);
    if (copied) {
      toast.success("Album link copied!");
    } else {
      toast.info(url);
    }
  };

  return (
    <article
      className="group flex flex-col gap-2.5"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Link
        href={`/photo-gallery/${album.id}`}
        className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-muted border border-border/70 shadow-xs block"
      >
        {slides.length > 0 ? (
          slides.map((img, idx) => {
            const isCurrent = idx === activeSlide;
            // Only mount current and adjacent slide for low-internet efficiency
            const isNext = idx === (activeSlide + 1) % slides.length;
            if (!isCurrent && !isNext && idx !== 0) return null;

            return (
              <img
                key={img.id}
                src={`/api/drive-image/${img.gdrive_file_id}?s=400`}
                alt={`${album.title} - photo ${idx + 1}`}
                loading={idx === 0 && index < 4 ? "eager" : "lazy"}
                decoding="async"
                className={cn(
                  "absolute inset-0 w-full h-full object-cover transition-opacity duration-700",
                  isCurrent ? "opacity-100 z-10" : "opacity-0 z-0",
                )}
              />
            );
          })
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
            <Images className="w-10 h-10 opacity-40" />
          </div>
        )}

        {/* Slider Indicator Dots */}
        {slides.length > 1 && (
          <div className="absolute bottom-2 inset-x-0 z-20 flex items-center justify-center gap-1.5 px-2">
            {slides.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                aria-label={`Show slide ${idx + 1}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveSlide(idx);
                }}
                className={cn(
                  "h-1.5 rounded-full transition-all cursor-pointer",
                  idx === activeSlide
                    ? "w-4 bg-primary shadow-xs"
                    : "w-1.5 bg-white/75 hover:bg-white",
                )}
              />
            ))}
          </div>
        )}
      </Link>

      <div className="flex flex-col gap-0.5 sm:gap-1 px-0.5">
        <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 min-w-0">
            <time dateTime={album.event_date} className="shrink-0">
              {formatDisplayDate(album.event_date)}
            </time>
            {album.location && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="inline-flex items-center gap-0.5 truncate">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{album.location}</span>
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={handleShare}
            className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
            aria-label="Share album link"
            title="Copy album link"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <Link
          href={`/photo-gallery/${album.id}`}
          className="text-xs sm:text-sm font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2 leading-snug"
        >
          {album.title}
        </Link>
      </div>
    </article>
  );
};
