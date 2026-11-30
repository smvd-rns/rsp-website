import { beforeEach, describe, expect, it, vi } from "vitest";
import { query } from "@/lib/db";
import {
  clearTrashAction,
  deleteCategoryPermanentlyAction,
  deleteRecordingPermanentlyAction,
  getTrashDataAction,
} from "./trash-actions";

vi.mock("@/lib/auth-utils", () => ({
  verifyAdmin: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/lib/db", () => ({
  query: vi.fn(),
}));

vi.mock("./category-actions", () => ({
  deleteCategoryWithContents: vi.fn().mockImplementation(async (id: number) => {
    mockDeleteCategoryPermanently(id);
    return { success: true };
  }),
}));

const mockDeleteCategoryPermanently = vi
  .fn()
  .mockResolvedValue({ success: true });
const mockDeleteRecordingPermanently = vi
  .fn()
  .mockResolvedValue({ success: true });
const mockClearTrashService = vi.fn().mockResolvedValue({
  success: true,
  deletedDriveCount: 2,
  deletedRecordingsCount: 1,
  deletedCategoriesCount: 1,
});

vi.mock("@/lib/upload-service", () => ({
  deleteCategoryPermanently: (id: number) => mockDeleteCategoryPermanently(id),
  deleteRecordingPermanently: (id: number) =>
    mockDeleteRecordingPermanently(id),
  clearTrashService: () => mockClearTrashService(),
}));

describe("trash-actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should prevent deleting root trash category (id: 1)", async () => {
    await expect(deleteCategoryPermanentlyAction(1)).rejects.toThrow(
      "Root trash category cannot be deleted.",
    );
    expect(mockDeleteCategoryPermanently).not.toHaveBeenCalled();
  });

  it("should delete category permanently", async () => {
    const res = await deleteCategoryPermanentlyAction(42);
    expect(mockDeleteCategoryPermanently).toHaveBeenCalledWith(42);
    expect(res).toEqual({ success: true });
  });

  it("should delete recording permanently", async () => {
    const res = await deleteRecordingPermanentlyAction(108);
    expect(mockDeleteRecordingPermanently).toHaveBeenCalledWith(108);
    expect(res).toEqual({ success: true });
  });

  it("should clear trash", async () => {
    const res = await clearTrashAction();
    expect(mockClearTrashService).toHaveBeenCalled();
    expect(res).toEqual({
      success: true,
      deletedDriveCount: 2,
      deletedRecordingsCount: 1,
      deletedCategoriesCount: 1,
    });
  });

  it("should fetch trash data including categories and recordings", async () => {
    vi.mocked(query).mockImplementation(async (sql: string) => {
      if (sql.includes("WHERE id = 1 OR url_path = 'trash'")) {
        return {
          rows: [{ id: 1, name: "Trash", path: "", url_path: "trash", orderind: 9999, allowed_roles: [1] }],
        } as any;
      }
      if (sql.includes("FROM rsp.categories")) {
        return {
          rows: [
            {
              id: 20,
              name: "Deleted Category",
              img: 5,
              image_url: null,
              path: "1",
              url_path: "trash.deleted-category",
              orderind: 0,
              parentid: 1,
              allowed_roles: [1],
            },
          ],
        } as any;
      }
      if (sql.includes("FROM rsp.recordings")) {
        return {
          rows: [
            {
              id: 101,
              name: "Deleted Recording",
              recdatetime: "2026-11-20T10:00:00Z",
              language: "Hindi",
              venue: "Pune",
              speaker: "Radheshyam Das",
              audioid: "audio123",
              videoid: null,
              orderind: 1,
              parentid: 1,
              comment: "orig_parentid:42;",
              gdriveid: "drive123",
            },
          ],
        } as any;
      }
      if (sql.includes("FROM rsp.materials")) {
        return {
          rows: [
            {
              id: 1,
              name: "notes.pdf",
              recordingid: 101,
              gdriveid: "matdrive1",
              type: "pdf",
            },
          ],
        } as any;
      }
      return { rows: [] } as any;
    });

    const res = await getTrashDataAction();
    expect(res.initialized).toBe(true);
    expect(res.categories).toHaveLength(1);
    expect(res.categories[0].name).toBe("Deleted Category");
    expect(res.recordings).toHaveLength(1);
    expect(res.recordings[0].name).toBe("Deleted Recording");
    expect(res.recordings[0].materials).toHaveLength(1);
    expect(res.recordings[0].materials![0].name).toBe("notes.pdf");
  });
});
