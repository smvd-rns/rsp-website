"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  deleteBannerImage,
  updateBannerImageDescription,
} from "@/app/actions/homepage-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { STORE } from "@/constants";
import {
  BANNER_IMAGES_QUERY_KEY,
  useBannerImages,
} from "@/hooks/use-banner-images";
import { getDB } from "@/lib/idb";
import { toast } from "@/lib/toast";
import { triggerSync } from "@/lib/utils";
import { BannerCard } from "./banner-card";
import { BannerDeleteDialog } from "./banner-delete-dialog";
import { BannerEditDescriptionDialog } from "./banner-edit-description-dialog";

const PAGE_SIZE = 20;

interface BrowseTabProps {
  selectedBannerId?: number | null;
  onSelectBanner: (bannerId: number) => void;
  onGoToUpload: () => void;
}

export const BrowseTab = ({
  selectedBannerId,
  onSelectBanner,
  onGoToUpload,
}: BrowseTabProps) => {
  const { data: bannerImages, isLoading } = useBannerImages();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [isDeleting, setIsDeleting] = useState<number | null>(null);
  const [bannerToDelete, setBannerToDelete] = useState<number | null>(null);

  const [editingBannerId, setEditingBannerId] = useState<number | null>(null);
  const [editingDescription, setEditingDescription] = useState("");

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setCurrentPage(1);
  };

  const filteredImages = useMemo(() => {
    if (!bannerImages) return [];
    const query = search.trim().toLowerCase();
    if (!query) return bannerImages;
    return bannerImages.filter((img) => {
      const descMatch = String(img.description || "")
        .toLowerCase()
        .includes(query);
      const idMatch =
        String(img.id).includes(query) || `#${img.id}`.includes(query);
      return descMatch || idMatch;
    });
  }, [bannerImages, search]);

  const totalItems = filteredImages.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const activePage = Math.min(currentPage, totalPages);

  const paginatedImages = useMemo(() => {
    const startIndex = (activePage - 1) * PAGE_SIZE;
    return filteredImages.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredImages, activePage]);

  const handleDelete = async (id: number) => {
    setIsDeleting(id);
    try {
      const res = await deleteBannerImage(id);
      if (!res.success) {
        toast.error(res.error || "Failed to delete banner image");
        return;
      }
      const db = await getDB();
      if (db) {
        await db.delete(STORE.BANNER_IMAGES, id);
      }
      toast.success("Banner image deleted successfully");
      await triggerSync([STORE.BANNER_IMAGES]);
      queryClient.invalidateQueries({ queryKey: BANNER_IMAGES_QUERY_KEY });
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete banner image");
    } finally {
      setIsDeleting(null);
      setBannerToDelete(null);
    }
  };

  const handleUpdateDescription = async (newDesc: string) => {
    if (!editingBannerId) return;
    try {
      const res = await updateBannerImageDescription(editingBannerId, newDesc);
      if (!res.success) {
        toast.error(res.error || "Failed to update description");
        return;
      }
      toast.success("Description updated");
      await triggerSync([STORE.BANNER_IMAGES]);
      queryClient.invalidateQueries({ queryKey: BANNER_IMAGES_QUERY_KEY });
    } catch (err) {
      console.error(err);
      toast.error("Failed to update description");
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search banner artworks library..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="pl-9 pr-9 h-9 text-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => handleSearchChange("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition"
              title="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          onClick={onGoToUpload}
          className="h-9 gap-1.5 font-semibold cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Upload & Crop New Artwork
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto min-h-[280px] max-h-[420px] p-1">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
              <Skeleton key={idx} className="aspect-[4/1] rounded-xl" />
            ))}
          </div>
        ): paginatedImages.length ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {
              paginatedImages.map((img) => (
                <BannerCard
                  key={img.id}
                  bannerId={img.id}
                  description={img.description}
                  isSelected={selectedBannerId === img.id}
                  isDeleting={isDeleting === img.id}
                  onSelect={() => onSelectBanner(img.id)}
                  onEditClick={() => {
                    setEditingBannerId(img.id);
                    setEditingDescription(img.description);
                  }}
                  onDeleteClick={() => setBannerToDelete(img.id)}
                />
              ))
            }
          </div>
        ) : (
        <div className="flex flex-col items-center justify-center py-16 text-center space-y-3 border-2 border-dashed border-border rounded-xl bg-muted/20">
          <p className="text-sm text-muted-foreground font-medium">
            No banner artworks found in library.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onGoToUpload}
            className="gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Upload First Banner Artwork
          </Button>
        </div>
        )}
      </div>

      {/* Pagination Footer */}
      {totalItems > PAGE_SIZE && (
        <div className="p-2.5 border-t bg-muted/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">
            Showing{" "}
            <strong className="text-foreground font-semibold">
              {(activePage - 1) * PAGE_SIZE + 1}
            </strong>{" "}
            to{" "}
            <strong className="text-foreground font-semibold">
              {Math.min(activePage * PAGE_SIZE, totalItems)}
            </strong>{" "}
            of{" "}
            <strong className="text-foreground font-semibold">
              {totalItems}
            </strong>{" "}
            artworks
          </span>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={activePage <= 1}
              className="h-7 px-2 rounded-md text-xs cursor-pointer"
            >
              <ChevronLeft className="h-3 w-3 mr-1" />
              Previous
            </Button>

            <span className="px-2 py-0.5 bg-card border rounded font-medium text-xs">
              Page {activePage} of {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={activePage >= totalPages}
              className="h-7 px-2 rounded-md text-xs cursor-pointer"
            >
              Next
              <ChevronRight className="h-3 w-3 ml-1" />
            </Button>
          </div>
        </div>
      )}

      <BannerDeleteDialog
        isOpen={!!bannerToDelete}
        onOpenChange={(open) => !open && setBannerToDelete(null)}
        onConfirm={() => bannerToDelete && handleDelete(bannerToDelete)}
        isDeleting={isDeleting === bannerToDelete}
      />

      <BannerEditDescriptionDialog
        isOpen={!!editingBannerId}
        onOpenChange={(open) => !open && setEditingBannerId(null)}
        description={editingDescription}
        onSave={handleUpdateDescription}
      />
    </div>
  );
};
