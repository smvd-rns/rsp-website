import { describe, expect, it, vi } from "vitest";
import type { PhotoAlbumImage } from "@/types/photo-gallery";
import { getHighResUrl, getThumbUrl, PhotoLightbox } from "./photo-lightbox";

const makeImage = (id: number, fileId: string): PhotoAlbumImage => ({
  id,
  album_id: 3,
  gdrive_file_id: fileId,
  file_name: `photo-${id}.jpg`,
  mime_type: "image/jpeg",
  size_bytes: 1024,
  order_ind: id,
  created_at: "2026-08-20T00:00:00Z",
});

describe("photo-lightbox", () => {
  it("builds expected high-res and thumbnail URLs", () => {
    expect(getHighResUrl("abc1234567")).toBe("/api/drive-image/abc1234567?s=1600");
    expect(getThumbUrl("abc1234567")).toBe("/api/drive-image/abc1234567?s=400");
  });

  it("exports PhotoLightbox component", () => {
    expect(typeof PhotoLightbox).toBe("function");
    const images = [makeImage(1, "driveid0001"), makeImage(2, "driveid0002")];
    expect(images).toHaveLength(2);
    expect(vi.fn()).toBeDefined();
  });
});
