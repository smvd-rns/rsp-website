"use client";

import axios from "axios";
import {
  Calendar,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Images,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  createPhotoAlbum,
  deletePhotoAlbum,
  getBatchPhotoUploadSessionUrls,
  getPhotoAlbums,
  preparePhotoAlbumDriveFolder,
  type UploadedPhotoInput,
  updatePhotoAlbum,
} from "@/app/actions/photo-gallery-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { uploadFileToDrive } from "@/lib/drive-upload";
import { toast } from "@/lib/toast";
import { cn, createLimiter } from "@/lib/utils";
import type { PhotoAlbum } from "@/types/photo-gallery";

interface QueuedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  progress: number;
  status: "queued" | "uploading" | "done" | "error";
}

interface PhotoGalleryManagerProps {
  initialAlbums: PhotoAlbum[];
}

export const PhotoGalleryManager = ({
  initialAlbums,
}: PhotoGalleryManagerProps) => {
  const [albums, setAlbums] = useState<PhotoAlbum[]>(initialAlbums);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Create / Edit Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<PhotoAlbum | null>(null);
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [queuedPhotos, setQueuedPhotos] = useState<QueuedPhoto[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<number[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState("");

  // Delete confirmation state
  const [albumToDelete, setAlbumToDelete] = useState<PhotoAlbum | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshAlbums = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await getPhotoAlbums({ page: 1, pageSize: 50 });
      setAlbums(res.albums);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load photo albums",
      );
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const resetForm = useCallback(() => {
    setQueuedPhotos((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.previewUrl);
      return [];
    });
    setEditingAlbum(null);
    setTitle("");
    setEventDate(new Date().toISOString().split("T")[0]);
    setLocation("");
    setDescription("");
    setRemovedImageIds([]);
    setUploadStatusText("");
  }, []);

  const openCreateDialog = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (album: PhotoAlbum) => {
    resetForm();
    setEditingAlbum(album);
    setTitle(album.title);
    setEventDate(album.event_date);
    setLocation(album.location || "");
    setDescription(album.description || "");
    setDialogOpen(true);
  };

  const addFiles = useCallback((files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (imageFiles.length === 0) {
      toast.warning("Please select image files (JPG, PNG, WebP, etc.).");
      return;
    }

    const added: QueuedPhoto[] = imageFiles.map((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      file,
      previewUrl: URL.createObjectURL(file),
      progress: 0,
      status: "queued",
    }));
    setQueuedPhotos((prev) => [...prev, ...added]);
  }, []);

  const removeQueuedPhoto = (id: string) => {
    setQueuedPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const toggleExistingImageRemoval = (imageId: number) => {
    setRemovedImageIds((prev) =>
      prev.includes(imageId)
        ? prev.filter((id) => id !== imageId)
        : [...prev, imageId],
    );
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error("Please enter an event or program title.");
      return;
    }
    if (!eventDate) {
      toast.error("Please select the event date.");
      return;
    }
    if (!editingAlbum && queuedPhotos.length === 0) {
      toast.error("Please add at least one photo.");
      return;
    }

    setIsSaving(true);
    try {
      setUploadStatusText("Preparing Google Drive folder...");
      const { folderId } = await preparePhotoAlbumDriveFolder(
        eventDate,
        cleanTitle,
        editingAlbum?.gdrive_folder_id,
        location,
      );

      const uploadedImages: UploadedPhotoInput[] = [];
      if (queuedPhotos.length > 0) {
        setUploadStatusText(
          `Preparing upload sessions for ${queuedPhotos.length} photos...`,
        );
        const origin =
          typeof window !== "undefined" ? window.location.origin : "";
        const sessions = await getBatchPhotoUploadSessionUrls(
          queuedPhotos.map((q) => ({
            fileName: q.file.name,
            mimeType: q.file.type || "image/jpeg",
          })),
          origin,
          folderId,
        );

        const limit = createLimiter(6);
        let completed = 0;

        await Promise.all(
          queuedPhotos.map((item, idx) =>
            limit(async () => {
              setQueuedPhotos((prev) =>
                prev.map((p) =>
                  p.id === item.id ? { ...p, status: "uploading" } : p,
                ),
              );
              setUploadStatusText(
                `Uploading photos to Google Drive (${completed}/${queuedPhotos.length})...`,
              );

              let fileId = "";
              const session = sessions[idx];
              if (session?.sessionUrl) {
                try {
                  const res = await axios.put(session.sessionUrl, item.file, {
                    headers: {
                      "Content-Type": item.file.type || "image/jpeg",
                    },
                    onUploadProgress: (progressEvent) => {
                      if (progressEvent.total) {
                        const pct = Math.round(
                          (progressEvent.loaded * 100) / progressEvent.total,
                        );
                        setQueuedPhotos((prev) =>
                          prev.map((p) =>
                            p.id === item.id ? { ...p, progress: pct } : p,
                          ),
                        );
                      }
                    },
                  });
                  fileId = res.data?.id || "";
                } catch {
                  fileId = "";
                }
              }

              if (!fileId) {
                fileId = await uploadFileToDrive(
                  item.file,
                  (percent) => {
                    setQueuedPhotos((prev) =>
                      prev.map((p) =>
                        p.id === item.id ? { ...p, progress: percent } : p,
                      ),
                    );
                  },
                  undefined,
                  folderId,
                );
              }

              completed += 1;
              setQueuedPhotos((prev) =>
                prev.map((p) =>
                  p.id === item.id
                    ? { ...p, status: "done", progress: 100 }
                    : p,
                ),
              );
              setUploadStatusText(
                `Uploading photos to Google Drive (${completed}/${queuedPhotos.length})...`,
              );

              uploadedImages.push({
                gdrive_file_id: fileId,
                file_name: item.file.name,
                mime_type: item.file.type || "image/jpeg",
                size_bytes: item.file.size,
              });
            }),
          ),
        );
      }

      setUploadStatusText("Saving album to database...");
      if (editingAlbum) {
        await updatePhotoAlbum(editingAlbum.id, {
          title: cleanTitle,
          event_date: eventDate,
          location,
          description,
          newImages: uploadedImages,
          removedImageIds,
        });
        toast.success("Photo album updated!");
      } else {
        await createPhotoAlbum({
          title: cleanTitle,
          event_date: eventDate,
          location,
          description,
          gdrive_folder_id: folderId,
          images: uploadedImages,
        });
        toast.success("Photo album created & uploaded to Google Drive!");
      }

      setDialogOpen(false);
      resetForm();
      await refreshAlbums();
    } catch (err) {
      console.error("Failed to save photo album:", err);
      toast.error(
        err instanceof Error ? err.message : "Failed to save photo album",
      );
    } finally {
      setIsSaving(false);
      setUploadStatusText("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!albumToDelete) return;
    setIsDeleting(true);
    try {
      await deletePhotoAlbum(albumToDelete.id);
      toast.success("Photo album deleted.");
      setAlbumToDelete(null);
      await refreshAlbums();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete photo album",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredAlbums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return albums;
    return albums.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.location || "").toLowerCase().includes(q) ||
        a.event_date.includes(q),
    );
  }, [albums, searchQuery]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading flex items-center gap-2.5">
            <Images className="w-7 h-7 text-primary" />
            Photo Gallery
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Upload event photos directly to Google Drive (CVMS / Photo Gallery /
            Year / Month / Event Title).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/photo-gallery" target="_blank">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ExternalLink className="w-4 h-4" />
              View Gallery
            </Button>
          </Link>
          <Button onClick={openCreateDialog} className="gap-1.5">
            <Plus className="w-4 h-4" />
            New Event Album
          </Button>
        </div>
      </div>

      {/* Search & View Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by event title, location, or date..."
              className="pl-9"
            />
          </div>
          {isRefreshing && (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          )}
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
          <Button
            type="button"
            variant={viewMode === "grid" ? "default" : "ghost"}
            size="sm"
            onClick={() => setViewMode("grid")}
            className="h-7 px-2.5 gap-1.5 text-xs"
            aria-label="Grid view"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Grid</span>
          </Button>
          <Button
            type="button"
            variant={viewMode === "list" ? "default" : "ghost"}
            size="sm"
            onClick={() => setViewMode("list")}
            className="h-7 px-2.5 gap-1.5 text-xs"
            aria-label="List view"
          >
            <List className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">List</span>
          </Button>
        </div>
      </div>

      {/* Albums Grid or List */}
      {filteredAlbums.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center flex flex-col items-center gap-3">
          <Images className="w-10 h-10 text-muted-foreground/60" />
          <p className="text-base font-semibold">No photo albums found</p>
          <p className="text-sm text-muted-foreground max-w-md">
            Create an event album and drag &amp; drop photos to organize them
            automatically in Google Drive.
          </p>
          <Button onClick={openCreateDialog} className="mt-2 gap-1.5">
            <Plus className="w-4 h-4" />
            Add First Album
          </Button>
        </div>
      ) : viewMode === "list" ? (
        <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
          {filteredAlbums.map((album) => {
            const cover = album.images[0];
            return (
              <div
                key={album.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-20 h-14 rounded-lg bg-muted overflow-hidden shrink-0 border border-border/60">
                    {cover ? (
                      <img
                        src={`/api/drive-image/${cover.gdrive_file_id}?s=200`}
                        alt={album.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                        <Images className="w-5 h-5 opacity-40" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <h3 className="font-semibold text-sm truncate">
                      {album.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {album.event_date}
                      </span>
                      {album.location && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {album.location}
                        </span>
                      )}
                      <span className="font-medium text-foreground">
                        {album.image_count}{" "}
                        {album.image_count === 1 ? "photo" : "photos"}
                      </span>
                      {album.gdrive_folder_id && (
                        <span className="inline-flex items-center gap-1 text-[11px]">
                          <FolderOpen className="w-3 h-3" />
                          Drive
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                  <Link href={`/photo-gallery/${album.id}`} target="_blank">
                    <Button variant="ghost" size="sm" className="gap-1 h-7 px-2 text-xs">
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditDialog(album)}
                    className="gap-1 h-7 px-2.5 text-xs"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAlbumToDelete(album)}
                    className="h-7 px-2 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filteredAlbums.map((album) => {
            const cover = album.images[0];
            return (
              <div
                key={album.id}
                className="rounded-xl border border-border bg-card overflow-hidden shadow-2xs flex flex-col"
              >
                <div className="aspect-[16/10] bg-muted relative overflow-hidden">
                  {cover ? (
                    <img
                      src={`/api/drive-image/${cover.gdrive_file_id}?s=400`}
                      alt={album.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <Images className="w-8 h-8 opacity-40" />
                    </div>
                  )}
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-background/90 text-foreground border border-border shadow-xs">
                    {album.image_count}{" "}
                    {album.image_count === 1 ? "photo" : "photos"}
                  </span>
                </div>

                <div className="p-3 flex flex-col gap-1.5 flex-1">
                  <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {album.event_date}
                    </span>
                    {album.location && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{album.location}</span>
                      </span>
                    )}
                  </div>
                  <h3 className="font-semibold text-sm line-clamp-2 leading-snug">
                    {album.title}
                  </h3>
                  {album.gdrive_folder_id && (
                    <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1 mt-auto">
                      <FolderOpen className="w-3 h-3" />
                      Synced in Drive
                    </p>
                  )}
                </div>

                <div className="px-3 py-2 border-t border-border bg-muted/20 flex items-center justify-between gap-1.5">
                  <Link href={`/photo-gallery/${album.id}`} target="_blank">
                    <Button variant="ghost" size="sm" className="gap-1 h-7 px-2 text-xs">
                      <ExternalLink className="w-3 h-3" />
                      Open
                    </Button>
                  </Link>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditDialog(album)}
                      className="gap-1 h-7 px-2 text-xs"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAlbumToDelete(album)}
                      className="h-7 px-2 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Album Dialog */}
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (isSaving) return;
          setDialogOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ImagePlus className="w-5 h-5 text-primary" />
              {editingAlbum ? "Edit Photo Album" : "Create Event Photo Album"}
            </DialogTitle>
            <DialogDescription>
              Photos are stored in Google Drive under{" "}
              <span className="font-medium text-foreground">
                CVMS / Photo Gallery / Year / Month / Event Title
              </span>
              .
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="album-title">Event / Program Title *</Label>
                <Input
                  id="album-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Janmashtami Mahotsav in Pune"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="album-date">Event Date *</Label>
                <Input
                  id="album-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="album-location">Location (Optional)</Label>
                <Input
                  id="album-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Pune, Maharashtra"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="album-description">
                  Short Description (Optional)
                </Label>
                <Textarea
                  id="album-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief highlights of the program..."
                  rows={2}
                />
              </div>
            </div>

            {/* Existing images when editing */}
            {editingAlbum && editingAlbum.images.length > 0 && (
              <div className="space-y-2">
                <Label>
                  Existing Photos ({editingAlbum.images.length - removedImageIds.length} kept)
                </Label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-h-44 overflow-y-auto p-1">
                  {editingAlbum.images.map((img) => {
                    const markedForRemoval = removedImageIds.includes(img.id);
                    return (
                      <div
                        key={img.id}
                        className={cn(
                          "relative aspect-square rounded-lg overflow-hidden border border-border",
                          markedForRemoval && "opacity-40 ring-2 ring-destructive",
                        )}
                      >
                        <img
                          src={`/api/drive-image/${img.gdrive_file_id}?s=200`}
                          alt={img.file_name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => toggleExistingImageRemoval(img.id)}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-background/90 border border-border flex items-center justify-center text-foreground hover:bg-destructive hover:text-destructive-foreground transition-colors cursor-pointer"
                          title={
                            markedForRemoval ? "Undo remove" : "Remove photo"
                          }
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Drag and Drop Uploader */}
            <div className="space-y-2">
              <Label>
                {editingAlbum ? "Add More Photos" : "Upload Photos *"}
              </Label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors flex flex-col items-center gap-2",
                  isDragging
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-primary/60 hover:bg-muted/40",
                )}
              >
                <UploadCloud className="w-8 h-8 text-primary" />
                <p className="text-sm font-medium">
                  Drag &amp; drop photos here, or click to browse
                </p>
                <p className="text-xs text-muted-foreground">
                  Supports multiple JPG, PNG, WebP images
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }
                  }}
                />
              </div>

              {queuedPhotos.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-h-48 overflow-y-auto p-1">
                  {queuedPhotos.map((item) => (
                    <div
                      key={item.id}
                      className="relative aspect-square rounded-lg overflow-hidden border border-border bg-muted"
                    >
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-full h-full object-cover"
                      />
                      {!isSaving && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeQueuedPhoto(item.id);
                          }}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-background/90 border border-border flex items-center justify-center text-foreground hover:bg-destructive hover:text-destructive-foreground transition-colors cursor-pointer"
                          aria-label="Remove queued photo"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {item.status === "uploading" && (
                        <div className="absolute inset-x-0 bottom-0 bg-background/85 px-1.5 py-0.5 text-[10px] font-semibold text-center">
                          {item.progress}%
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {uploadStatusText && (
              <div className="flex items-center gap-2 text-xs text-primary font-medium bg-primary/10 px-3 py-2 rounded-lg">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{uploadStatusText}</span>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} className="gap-1.5">
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingAlbum ? "Save Changes" : "Upload & Publish"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={Boolean(albumToDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setAlbumToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Photo Album?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove &ldquo;{albumToDelete?.title}&rdquo; from the
              website and move its Google Drive folder to Trash.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Deleting..." : "Delete Album"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
