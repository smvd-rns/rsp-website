"use client";

import { Calendar, Folder, MapPin, Share2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";
import { copyToClipboard } from "@/lib/utils";
import type { PhotoAlbum } from "@/types/photo-gallery";
import { getHighResUrl, getThumbUrl, PhotoLightbox } from "./photo-lightbox";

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
  const preloadedIdsRef = useRef<Set<string>>(new Set());

  const preloadHighRes = useCallback((gdriveFileId: string) => {
    if (preloadedIdsRef.current.has(gdriveFileId)) return;
    preloadedIdsRef.current.add(gdriveFileId);
    const img = new window.Image();
    img.src = getHighResUrl(gdriveFileId);
  }, []);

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
            onMouseEnter={() => preloadHighRes(img.gdrive_file_id)}
            onFocus={() => preloadHighRes(img.gdrive_file_id)}
            onClick={() => setLightboxIndex(idx)}
            className="group relative aspect-square rounded-xl overflow-hidden bg-muted border border-border/60 shadow-2xs hover:shadow-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <img
              src={getThumbUrl(img.gdrive_file_id)}
              alt={img.file_name}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </button>
        ))}
      </div>

      {/* Lightbox Modal */}
      {lightboxIndex !== null && (
        <PhotoLightbox
          images={album.images}
          albumTitle={album.title}
          currentIndex={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onShare={handleShare}
        />
      )}
    </div>
  );
};
