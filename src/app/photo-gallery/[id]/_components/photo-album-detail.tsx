"use client";

import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Folder,
  Loader2,
  MapPin,
  Share2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";
import { copyToClipboard } from "@/lib/utils";
import type { PhotoAlbum } from "@/types/photo-gallery";

interface PhotoAlbumDetailProps {
  album: PhotoAlbum;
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

export const PhotoAlbumDetail = ({ album }: PhotoAlbumDetailProps) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isImageLoading, setIsImageLoading] = useState(false);

  const activeImage =
    lightboxIndex !== null ? album.images[lightboxIndex] || null : null;

  const showPrev = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || album.images.length === 0) return prev;
      setIsImageLoading(true);
      return (prev - 1 + album.images.length) % album.images.length;
    });
  }, [album.images.length]);

  const showNext = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || album.images.length === 0) return prev;
      setIsImageLoading(true);
      return (prev + 1) % album.images.length;
    });
  }, [album.images.length]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      else if (e.key === "ArrowLeft") showPrev();
      else if (e.key === "ArrowRight") showNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, showPrev, showNext]);

  const handleShare = async () => {
    const url = window.location.href;
    const copied = await copyToClipboard(url);
    if (copied) {
      toast.success("Album link copied!");
    } else {
      toast.info(url);
    }
  };

  return (
    <div className="flex flex-col gap-5 py-4">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-muted-foreground"
      >
        <Link href="/" className="hover:text-foreground transition-colors">
          Home
        </Link>
        <span>&rsaquo;</span>
        <Link
          href="/photo-gallery"
          className="hover:text-foreground transition-colors"
        >
          Photo Gallery
        </Link>
        <span>&rsaquo;</span>
        <span className="font-semibold text-foreground line-clamp-1">
          {album.title}
        </span>
      </nav>

      {/* Album Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg sm:text-xl font-bold font-heading flex items-center gap-2 text-foreground">
            <Folder className="w-5 h-5 text-primary shrink-0" />
            <span>{album.title}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {formatDisplayDate(album.event_date)}
            </span>
            {album.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {album.location}
              </span>
            )}
            <span>
              {album.images.length}{" "}
              {album.images.length === 1 ? "photo" : "photos"}
            </span>
          </div>
          {album.description && (
            <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
              {album.description}
            </p>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleShare}
          className="gap-1.5 self-start sm:self-center shrink-0"
        >
          <Share2 className="w-4 h-4" />
          Share
        </Button>
      </div>

      {/* 6-Column Photo Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {album.images.map((img, idx) => (
          <button
            key={img.id}
            type="button"
            onClick={() => {
              setIsImageLoading(true);
              setLightboxIndex(idx);
            }}
            className="group relative aspect-square rounded-xl overflow-hidden bg-muted border border-border/60 shadow-2xs hover:shadow-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <img
              src={`/api/drive-image/${img.gdrive_file_id}?s=400`}
              alt={img.file_name}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </button>
        ))}
      </div>

      {/* Lightbox Modal */}
      {activeImage && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xs flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="w-full max-w-6xl flex items-center justify-between text-white pb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs sm:text-sm font-medium text-white/85">
              {lightboxIndex + 1} / {album.images.length} &middot;{" "}
              {album.title}
            </span>
            <div className="flex items-center gap-2">
              <a
                href={`/api/drive-image/${activeImage.gdrive_file_id}?s=1600`}
                download={activeImage.file_name}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                aria-label="Download photo"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                aria-label="Close viewer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="relative flex-1 w-full max-w-6xl flex items-center justify-center min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            {album.images.length > 1 && (
              <button
                type="button"
                onClick={showPrev}
                className="absolute left-1 sm:left-3 z-10 p-2.5 rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors cursor-pointer"
                aria-label="Previous photo"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {isImageLoading && (
              <>
                <img
                  src={`/api/drive-image/${activeImage.gdrive_file_id}?s=400`}
                  alt=""
                  aria-hidden="true"
                  className="max-h-[82vh] max-w-full object-contain rounded-lg select-none blur-[1px] opacity-85"
                />
                <Loader2 className="w-7 h-7 text-white animate-spin absolute" />
              </>
            )}

            <img
              key={activeImage.id}
              src={`/api/drive-image/${activeImage.gdrive_file_id}?s=1600`}
              alt={activeImage.file_name}
              onLoad={() => setIsImageLoading(false)}
              onError={() => setIsImageLoading(false)}
              className={
                isImageLoading
                  ? "sr-only"
                  : "max-h-[82vh] max-w-full object-contain rounded-lg select-none"
              }
            />

            {album.images.length > 1 && (
              <button
                type="button"
                onClick={showNext}
                className="absolute right-1 sm:right-3 z-10 p-2.5 rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors cursor-pointer"
                aria-label="Next photo"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
