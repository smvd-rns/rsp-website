"use client";

import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { TabsContent } from "@/components/ui/tabs";
import { useImages } from "@/hooks/use-images";
import { getImageUrl } from "@/lib/image-utils";
import { ImageCard } from "./image-card";
import { ImageDeleteDialog } from "./image-delete-dialog";
import { ImageEditDescriptionDialog } from "./image-edit-description-dialog";

const PAGE_SIZE = 20;

interface BrowseTabContentProps {
  currentImageId?: number | null;
  onSelectImage: (id: number, url?: string) => void;
}

export const BrowseTabContent = ({
  currentImageId,
  onSelectImage,
}: BrowseTabContentProps) => {
  const { data: images, isLoading } = useImages();
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [isDeleting, setIsDeleting] = useState<number | null>(null);
  const [imageToDelete, setImageToDelete] = useState<number | null>(null);

  const [editingImageId, setEditingImageId] = useState<number | null>(null);
  const [editingDescription, setEditingDescription] = useState("");

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setCurrentPage(1);
  };

  const filteredImages = useMemo(() => {
    if (!images) return [];
    const query = search.trim().toLowerCase();
    if (!query) return images;

    return images.filter((img) => {
      const descMatch = String(img.description || "")
        .toLowerCase()
        .includes(query);
      const idMatch =
        String(img.id).includes(query) || `#${img.id}`.includes(query);
      const webpMatch = String(img.webp || "").toLowerCase().includes(query);
      return descMatch || idMatch || webpMatch;
    });
  }, [images, search]);

  const totalItems = filteredImages.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const activePage = Math.min(currentPage, totalPages);

  const paginatedImages = useMemo(() => {
    const startIndex = (activePage - 1) * PAGE_SIZE;
    return filteredImages.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredImages, activePage]);

  return (
    <>
      <TabsContent
        value="browse"
        className="flex-1 overflow-hidden m-0 flex flex-col"
      >
            <div className="p-4 border-b flex items-center justify-between gap-3 bg-muted/10">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search images by name, description, or #ID..."
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="pl-9 pr-9"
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
              {totalItems > 0 && (
                <span className="text-xs text-muted-foreground whitespace-nowrap hidden sm:inline-block font-medium">
                  {totalItems} image{totalItems !== 1 ? "s" : ""}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {isLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: ok for skeleton
                    <Skeleton key={idx} className="aspect-video rounded-lg" />
                  ))}
                </div>
              ): paginatedImages.length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {
                    paginatedImages.map((img) => {
                      const url =
                        img.url ||
                        (img.webp?.startsWith("http")
                          ? img.webp
                          : img.webp
                            ? `https://lh3.googleusercontent.com/d/${img.webp}=s400`
                            : getImageUrl("img", img.id, "webp"));
                      const avifUrl = img.url || getImageUrl("img", img.id, "avif");
                      return (
                        <ImageCard
                          key={img.id}
                          url={url}
                          avifUrl={avifUrl}
                          description={img.description}
                          isSelected={currentImageId === img.id}
                          isDeleting={isDeleting === img.id}
                          onSelect={() => onSelectImage(img.id, url)}
                          onEditClick={() => {
                            setEditingImageId(img.id);
                            setEditingDescription(img.description || "");
                          }}
                          onDeleteClick={() => setImageToDelete(img.id)}
                        />
                      );
                    })
                  }
            </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground py-12 gap-2">
                  <p className="text-sm font-medium">No images found</p>
                  {search && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSearchChange("")}
                      className="text-xs rounded-lg"
                    >
                      Clear Search
                    </Button>
                  )}
                </div>
          )}
              </div>

              {/* Pagination Controls (20 per page) */}
              {totalItems > PAGE_SIZE && (
                <div className="p-3 border-t bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground text-center sm:text-left">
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
                    images
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={activePage <= 1}
                      className="h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                      Previous
                    </Button>

                    <div className="flex items-center px-2.5 py-1 bg-card border rounded-md font-semibold text-xs text-foreground shadow-2xs">
                      Page {activePage} of {totalPages}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={activePage >= totalPages}
                      className="h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </TabsContent>

            <ImageDeleteDialog
              imageToDelete={imageToDelete}
              setImageToDelete={setImageToDelete}
              isDeleting={isDeleting}
              setIsDeleting={setIsDeleting}
            />

            <ImageEditDescriptionDialog
              editingImageId={editingImageId}
              setEditingImageId={setEditingImageId}
              editingDescription={editingDescription}
              setEditingDescription={setEditingDescription}
            />
          </>
          );
};
