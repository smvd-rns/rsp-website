import { describe, expect, it, vi } from "vitest";
import { STORE } from "@/constants";

const mockDbData: Record<string, any[]> = {
  [STORE.SPEAKERS]: [{ id: 1, name: "HG Radheshyam Das" }],
  [STORE.LANGUAGES]: [{ id: 1, name: "English" }],
  [STORE.CONTENT_TYPES]: [{ id: 1, name: "Lecture" }],
  [STORE.VENUES]: [{ id: 1, name: "NVCC Pune" }],
  [STORE.EVENTS]: [{ id: 1, name: "Janmashtami", short_name: "Jan" }],
};

vi.mock("@/lib/idb", () => ({
  getDB: () =>
    Promise.resolve({
      getAll: (table: string) => Promise.resolve(mockDbData[table] || []),
      transaction: () => ({
        store: { put: vi.fn() },
        done: Promise.resolve(),
      }),
    }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    setQueryData: vi.fn(),
  }),
  useQuery: ({ queryKey, queryFn }: any) => {
    return {
      data: mockDbData[queryKey?.[0]] || undefined,
      isLoading: false,
      queryFn,
    };
  },
}));

import { useDictionaries } from "./use-dictionaries";

describe("use-dictionaries suite", () => {
  it("provides dictionary stores for admin forms", () => {
    const dicts = useDictionaries();
    expect(dicts.speakers).toHaveLength(1);
    expect(dicts.languages).toHaveLength(1);
    expect(dicts.contentTypes).toHaveLength(1);
    expect(dicts.venues).toHaveLength(1);
    expect(dicts.events).toHaveLength(1);
    expect(dicts.speakers[0].name).toBe("HG Radheshyam Das");
    expect(dicts.venues[0].name).toBe("NVCC Pune");
  });
});
