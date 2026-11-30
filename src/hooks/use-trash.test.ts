import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as trashActions from "@/app/actions/trash-actions";
import { STORE } from "@/constants";
import * as idb from "@/lib/idb";
import { useTrashPage } from "./use-trash";

vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn((options: any) => options),
}));

describe("useTrashPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should return live data from getTrashDataAction when available", async () => {
    vi.spyOn(trashActions, "getTrashDataAction").mockResolvedValue({
      categories: [
        {
          id: 10,
          name: "Live Trashed Category",
          path: "1",
          url_path: "trash.c1",
        } as any,
      ],
      recordings: [
        {
          id: 50,
          name: "Live Trashed Recording",
          category_id: 1,
        } as any,
      ],
      initialized: true,
    });

    const queryDef = useTrashPage() as any;
    const res = await queryDef.queryFn();

    expect(res.initialized).toBe(true);
    expect(res.categories).toHaveLength(1);
    expect(res.recordings).toHaveLength(1);
  });

  it("should fall back to IDB when getTrashDataAction fails and return empty arrays", async () => {
    vi.spyOn(trashActions, "getTrashDataAction").mockRejectedValue(
      new Error("Network error"),
    );

    const mockDb = {
      getAll: vi.fn().mockResolvedValue([]),
    };
    vi.spyOn(idb, "getDB").mockResolvedValue(mockDb as any);

    const queryDef = useTrashPage() as any;
    const res = await queryDef.queryFn();

    expect(res.initialized).toBe(true);
    expect(res.categories).toHaveLength(0);
  });

  it("should fall back to IDB and return categories and recordings in trash", async () => {
    vi.spyOn(trashActions, "getTrashDataAction").mockRejectedValue(
      new Error("Network error"),
    );

    const mockCategories = [
      { id: 999, url_path: "trash", path: "0" },
      { id: 10, path: "999", name: "Trashed Category" },
      { id: 20, path: "0", name: "Active Category" },
    ];
    const mockRecordings = [
      { id: 50, category_id: 999, title: "Trashed Recording" },
      { id: 60, category_id: 20, title: "Active Recording" },
    ];

    const mockDb = {
      getAll: vi.fn().mockImplementation((store) => {
        if (store === STORE.CATEGORIES) return Promise.resolve(mockCategories);
        if (store === STORE.RECORDINGS) return Promise.resolve(mockRecordings);
        return Promise.resolve([]);
      }),
    };
    vi.spyOn(idb, "getDB").mockResolvedValue(mockDb as any);

    const queryDef = useTrashPage() as any;
    const res = await queryDef.queryFn();

    expect(res.initialized).toBe(true);
    expect(res.categories).toHaveLength(1);
    expect(res.recordings).toHaveLength(1);
  });
});
